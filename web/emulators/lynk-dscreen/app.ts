/** LynkDScreen: the main calling screen of LynkQueue (NEW UPDATE 4; build section 3B), on any TV with a browser, display board or
 *  monitor. It only follows the queue keeper: the tickets being called and their counters, "back soon", how many wait in each
 *  section and the QR code to join (changing every few minutes when people may join only at the place). A chime plays and a voice
 *  reads each call in up to two languages. The same screen can show a licensed money changer's own rates (LynkExchange's rate
 *  board, ts/src/xcboard.ts). The buttons beside it play reception and the counters. Ticket numbers only, never a name. */
import { ringFor } from "../../../ts/src/soundplay.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, newId, panelChange, panelHtml, reducedMotion, stateButtons } from "../../../ts/src/emulator.js";
import { turnDevice } from "../../../ts/src/turn.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import type { UserState } from "../../../ts/src/pos.js";
import type { T } from "../../../ts/src/shell.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { QueueDesk, pairCode, pairCodeAt, quDriver, quScreenView, quVoice, quReadIn } from "../../../ts/src/queuedesk.js";
import type { QuLook, QuPlan } from "../../../ts/src/queuedesk.js";
import { SurveyDesk, svScreenView } from "../../../ts/src/surveydesk.js";
import type { SvPlan } from "../../../ts/src/surveydesk.js";
import type { AtTier } from "../../../ts/src/attenddesk.js";
import { ckBoardHtml } from "../../../ts/src/scanview.js";
import { qrSvg } from "../../../ts/src/qr.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { LiveRates } from "../../../ts/src/xcratelive.js";
import { SAMPLE_USD_RATES } from "../../../ts/src/fxsample.generated.js";
import { sampleRate } from "../../../ts/src/samplefx.js";
import { xbBoardView, xbPages, xbRows } from "../../../ts/src/xcboard.js";
import type { XbLook } from "../../../ts/src/xcboard.js";
import { LiveRoom } from "../../../ts/src/classroom.js";
import type { RmCourse } from "../../../ts/src/classroom.js";
import type { AcQuestion } from "../../../ts/src/academy.js";
import { rmAct, rmDriveHtml, rmInput, rmNote, rmScreenHtml } from "../../../ts/src/classroomview.js";
import type { RmLook } from "../../../ts/src/classroomview.js";
import { ScreenShow, ssBandHtml, ssBoardHtml, ssToday } from "../../../ts/src/screenshow.js";
import { LiveArrivals, abAct, abBoardHtml, abStaffHtml, abVoice } from "../../../ts/src/arriveboard.js";
import type { AbFact, AbWay } from "../../../ts/src/arriveboard.js";
import { SignAds } from "../../../ts/src/signads.js";
import { spMinuteAt, spNew, spNow, spRestHtml, spTurn } from "../../../ts/src/screenplan.js";
import { MpScene } from "../../../ts/src/mapdraw.js";
import type { MpRoadClass } from "../../../ts/src/mapdraw.js";
import type { LocPlace } from "../../../ts/src/location.js";
import { LiveMapWall, MapWallCanvas, mwPlaceHtml, mwPrivateHtml, mwUnitsHtml } from "../../../ts/src/mapwall.js";
import type { MwLook, MwUnit } from "../../../ts/src/mapwall.js";
import { MAP_WALL_SAMPLE } from "../../../ts/src/mapwallsample.generated.js";
import { VoteWall } from "../../../ts/src/votewall.js";
import type { VwView } from "../../../ts/src/votewall.js";
import { watchNames } from "../../../ts/src/names.js";

import { betAdultAge } from "../../../ts/src/betting.js";
import { bfBoardHtml, bfSample } from "../../../ts/src/betself.js";

declare const DATA: Build & { people: { queue: Record<AtTier, QuPlan>; survey: Record<AtTier, SvPlan> } };
const TIERS = ["free", "plus", "pro", "max"] as const;
const S: PanelState & { ticks: number; sound: boolean; said: string; second: string; poll?: boolean; room?: boolean; many?: boolean; board: "" | AbWay | "notices" | "map" | "vehicles" | "check"; calls: string; bet?: boolean; check?: string; vote?: VwView; rates?: "rates" | "old"; page?: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: true, lang: "en", ticks: 0, sound: false, said: "", second: "", board: "", calls: "" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
quReadIn(() => S.lang);
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <E extends HTMLElement>(sel: string): E => document.querySelector(sel) as E;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const QUEUE = new QueueDesk((type, payload, origin) => { LOG.emit(type, payload, origin); }, DATA.people.queue);
/** LynkSurvey on the same wall: the live poll builds up as people answer (never below 5 answers) with the QR to answer. */
const SV = new SurveyDesk((type, payload, origin) => { LOG.emit(type, payload, origin); }, DATA.people.survey);
SV.currency = () => C.pack().currency;
const clock = (ms: number): string => new Intl.DateTimeFormat(`${W.htmlLang()}-${C.pack().code}`, { timeZone: C.pack().tz, hour: "2-digit", minute: "2-digit" }).format(ms);
const look = (): QuLook => ({ t, icon, clock, money: (c) => C.money(c, "USD"), online: S.online, partner: !S.realUser, mayManage: false, place: t("ds_place"), powered: `<small class="pb">${esc(t("ppl_qu_powered", { brand: "LynkOmni" }))}</small>` });
/** The voice reads in the place's languages (only the words change; the number is read character by character in every one). */
const speakIn = (lang: string): T => (k, vars = {}) => (W.isTest() ? t(k, vars) : (DATA.i18n[lang]?.texts[k] ?? DATA.i18n["en"]?.texts[k] ?? k).replace(/\{(\w+)\}/g, (m, v: string) => (v in vars ? String(vars[v]) : m)));
/** LynkExchange's rate board: a sample seller with its own prices, worked from LynkOmni's one table of sample rates. */
const now = (): number => Math.floor(Date.now() / 1000);
const locale = (): string => (S.lang.startsWith("xx") ? "en" : W.htmlLang());
const decimals = (cur: string): number => new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 2;
const bdNum = (n: string): string => { const d = n.split(".")[1]?.length ?? 0; try { return new Intl.NumberFormat(locale(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(n as unknown as number); } catch { return n; } };
const curName = (cur: string): string => { try { return new Intl.DisplayNames([locale()], { type: "currency", fallback: "none" }).of(cur) ?? ""; } catch { return ""; } };
const boardLook = (): XbLook => ({ t, esc, icon, num: bdNum, money: (n, cur) => C.money(n, cur), clock: (x) => clock(x * 1000), name: curName, decimals });
const boardHome = (): string => { const c = C.pack().currency; return SAMPLE_USD_RATES[c] ? c : "USD"; };
function boardRates(): LiveRates {
  const R = new LiveRates(now), home = boardHome(), at = now() - (S.rates === "old" ? 86_400 : 900), sells: LiveRates["sellers"][number]["sells"] = {};
  for (const cur of Object.keys(SAMPLE_USD_RATES).filter((c) => c !== home).sort((a, b) => (a < b ? -1 : 1))) {
    const m = sampleRate(cur, home, decimals); if (!m) continue; const one = { fee: 0, least: 1, most: 10 ** 12, t: at };
    sells[`${cur}-${home}`] = { ...one, rate: [m[0] * 99, m[1] * 100] }; sells[`${home}-${cur}`] = { ...one, rate: [m[1] * 100, m[0] * 101] };
  }
  R.sellers.push({ id: "s1", name: "Old Market Change", country: C.pack().code, home, licence: "S-s1", regulator: "", until: now() + 90 * 86_400, counter: true, sells }); return R;
}
const boardLines = (): number => (S.turn === "sideways" ? 7 : 6);
const boardCount = (): number => xbPages(xbRows(boardRates(), "s1", boardHome(), decimals).length, boardLines());
/** A class on this screen (ts/src/classroom.ts): the teacher leads it from the phone beside it. A sample course whose words are in the reader's language. */
const ROOM = new LiveRoom(Date.now), TEACHER = "tom", SCREEN = "wall"; let RNOTE = "";
const rmq = (id: string, kind: "one" | "yes_no", text: string, right: number, explain: string, options?: string[]): AcQuestion => ({ id, bank: "main", kind, level: "easy", points: 1, text, right: [right], explain, ...(options ? { options } : {}) });
const COURSES: RmCourse[] = [{ id: "fire", title: "ac_s_fire", version: 1, teachers: [TEACHER], exam: [], lessons: [{ id: "l1", title: "ac_s_f1t", text: { x: "ac_s_f1" } }, { id: "l2", title: "ac_s_f2t", text: { x: "ac_s_f2" } }], questions: [rmq("q1", "one", "ac_s_q1", 1, "ac_s_q1e", ["ac_s_q1a", "ac_s_q1b", "ac_s_q1c"]), rmq("q2", "yes_no", "ac_s_q2", 1, "ac_s_q2e")] }];
const rmSay = (s: string): string => (/^ac_s_\w+$/.test(s) ? t(s) : s);
const rmLook = (): RmLook => ({ t, icon: (id) => icon(id), num: (n) => new Intl.NumberFormat(C.locale()).format(n), pct: (n) => new Intl.NumberFormat(C.locale(), { style: "percent" }).format(n / 100), say: rmSay, btn: "primary", ghost: "ghost" });
function classroom(): boolean {
  const v = ROOM.view(SCREEN, S.lang, rmSay), L = rmLook(), tl = $("#till"); if (!v && !S.room) return false;
  if (v) $("#screen").innerHTML = rmScreenHtml(v, { ...L, place: t("ds_place"), clock: clock(Date.now()), footer: look().powered });
  applyRoot(tl, W); tl.innerHTML = rmDriveHtml(ROOM, TEACHER, SCREEN, COURSES, S.lang, L, RNOTE); return v !== null;
}
let VW = new VoteWall(Date.now);
const DM = new DeviceMode(DEVICES, "queue-display");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => undefined, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });

/** The chime and the voice through the screen's own speaker: two soft notes, then the call read aloud. Off until switched on, and silent where the browser has no sound. */
function chime(text: string, lang: string): void {
  if (!S.sound) return;
  ringFor("call", twoNotes);   // the manager's own sound for calls (Device settings), else the two soft notes
  try { if ("speechSynthesis" in window) { const u = new SpeechSynthesisUtterance(text); u.lang = lang; window.speechSynthesis.speak(u); } } catch { /* no voice here: the screen still shows the call in words */ }
}
function twoNotes(): void {
  try {
    const AC = (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext; if (!AC) return;
    const ac = new AC(), now = ac.currentTime;
    for (const [i, f] of [660, 880].entries()) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.0001, now + i * 0.22); g.gain.exponentialRampToValueAtTime(0.2, now + i * 0.22 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.22 + 0.2); o.connect(g).connect(ac.destination); o.start(now + i * 0.22); o.stop(now + i * 0.22 + 0.21); }
  } catch { /* no sound on this device: the screen still shows and says the call in words */ }
}
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A): the connect request, the disconnected and locked screens,
 *  practice mode, key tones and vibration, the hardware helper and the delivery menu. */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "queue.board", "Waiting room", { short_side: 1080, keys: true, speaker: true }, "tv"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
const KW = wireKit(KIT, { t, icon: (id, cls) => icon(id, cls), online: () => S.online, redraw: () => draw() });
/** The business's own news and offers between calls: a sample of what the owner put on the screens. */
const SHOW = new ScreenShow(); const OWNER = { id: "o1", role: "owner" };
const today = (): string => ssToday(Date.now(), C.pack().tz);
const showDay = (d: string): string => new Intl.DateTimeFormat(C.locale(), { timeZone: "UTC", day: "numeric", month: "long" }).format(Date.parse(d));
function band(lastCall: number | null): string {
  const d = today(); SHOW.items = []; for (const [kind, title, text] of [["news", "ss_h_title", "ss_h_text"], ["offer", "p_soup", ""]] as const) SHOW.add({ kind, title: t(title), text: text ? t(text) : "", from: d, until: kind === "offer" ? ssToday(Date.now() + 5 * 86_400_000, C.pack().tz) : "" }, OWNER, Date.now(), d);
  return ssBandHtml(SHOW.current(Date.now(), d, lastCall), { t, day: showDay, icon });
}
/** Arrivals and departures on the same screen (ts/src/arriveboard.ts): a sample timetable, with the staff and the vehicles played beside it. */
let AR = new LiveArrivals(), SILENT = false;
const arLook = (): { t: T; locale: string; clock: (ms: number) => string; icon: (id: string) => string } => ({ t, locale: C.locale(), clock, icon: (id) => icon(id) });
function arrivalsSample(kind: string): void {
  AR = new LiveArrivals(); SILENT = kind === "arrivals-silent"; const now = Date.now(), MIN = 60_000, w: AbWay = kind === "departures" ? "out" : "in"; if (kind === "arrivals-none") return;
  const list: [string, string, string, number, boolean?][] = [["12", "Accra", "3", 2, true], ["7A", "Porto", "1", 6], ["12", "Lima", "3", 11, true], ["N4", "Osaka", "2", 19], ["31", "Oslo", "4", 34], ["7A", "Porto", "1", 48], ["12", "Accra", "3", 62, true], ...(kind === "arrivals-many" ? Array.from({ length: 12 }, (_, i): [string, string, string, number] => [`${40 + i}`, "Santa Cruz de la Sierra", `${i + 1}`, 65 + i * 4]) : [])];
  if (kind === "arrivals-few") list.length = 2;
  const ids = list.map(([line, place, bay, m, ramp]) => { const id = newId(); AR.plan({ id, way: w, line, place, bay, planned: Math.round(now / MIN + m) * MIN, ramp: ramp === true }); return id; });
  const say = (i: number, x: Partial<AbFact> & Pick<AbFact, "what">): void => { AR.take({ id: newId(), trip: ids[i]!, at: now, by: "motion", ...x }, SILENT ? now - 10 * MIN : now); };
  say(0, { what: "here" }); say(1, { what: "expected", time: now + 6 * MIN }); if (ids.length < 4) return; say(2, { what: "expected", time: now + 18 * MIN }); say(2, { what: "room", room: "few" }); say(3, { what: "cancelled", by: "staff" });
}
function arrivals(way: AbWay): void {
  const el = $("#screen"), now = Date.now(); if (!SILENT) AR.heard(now); const v = AR.view(now, way, spTurn(PLAN, S.turn, true) === "sideways" ? "sideways" : "upright"), key = v.call?.key ?? "", L = arLook();
  el.innerHTML = abBoardHtml(v, way, { ...L, place: t("ds_place"), now, flash: v.call !== null && now - v.call.row.hereAt! < 20_000, digits: (n) => new Intl.NumberFormat(C.locale()).format(n), footer: look().powered })
    + signHtml(STOP, v.fresh && v.pages === 1 && v.rows.length <= 2) + `<div class="ds-keys"><button type="button" class="ghost" data-act="ds:arsay" ${v.call ? "" : "disabled"}>${esc(t("ds_say_again"))}</button><button type="button" class="ghost" data-act="ds:sound" aria-pressed="${S.sound}">${esc(t("ds_sound"))}: ${esc(t(S.sound ? "ppl_on" : "ppl_off"))}</button></div>`;
  if (v.call && key !== S.calls) for (const l of S.second && S.second !== S.lang ? [S.lang, S.second] : [S.lang]) chime(abVoice(v.call.row, speakIn(l)), W.isTest() ? "en" : l);
  S.calls = key; const tl = $("#till"); applyRoot(tl, W); tl.innerHTML = abStaffHtml(AR, now, L);
}
/** The screen network a business may join (ts/src/signads.ts): between its own content, and on the stop board only when the departures leave
 *  room. A call and the departures always come first. */
const ADV = { on: false }, ADS1 = [{ id: "sample", text: "", sample: true }], sampleAds = (): { id: string; text: string; sample: boolean }[] => ADS1.map((x) => ({ ...x, text: t("ad_sample_text") }));
const SIGN = new SignAds("dscreen_signage", { now: Date.now, ads: sampleAds, seen: () => undefined }), STOP = new SignAds("stop_board", { now: Date.now, ads: sampleAds, seen: () => undefined });
const signHtml = (s: SignAds, free: boolean): string => s.html(s.current({ screen: "home", country_on: ADV.on, hosting: ADV.on, ad_free: S.tier !== "free" }, free), { t, esc, icon: (id) => icon(id) });
/** The notice board (ts/src/screenshow.ts): news, offers, events and open jobs of the place on the whole screen. Samples. */
const NOTES = new ScreenShow();
function noticesSample(many: boolean): void {
  NOTES.items = []; const d = today(), day = (n: number): string => ssToday(Date.now() + n * 86_400_000, C.pack().tz), add = (kind: "news" | "offer" | "event" | "job", title: string, text: string, until: string): void => { NOTES.add({ kind, title, text, from: d, until }, OWNER, Date.now(), d); };
  add("event", t("ss_event"), t("ds_place"), day(3)); add("job", t("role_cashier"), t("sample_shop"), day(12)); add("offer", t("p_soup"), "", day(5)); add("news", t("ss_h_title"), t("ss_h_text"), ""); if (many) for (const [i, k] of (["role_kitchen_staff", "role_rider"] as const).entries()) add("job", t(k), t("sample_shop"), day(20 + i));
}
function notices(): void {
  const el = $("#screen"), now = Date.now(); if (!NOTES.items.length) noticesSample(S.many === true);
  el.innerHTML = ssBoardHtml(NOTES.board(now, today()), { t, day: showDay, icon, place: t("ds_place"), clock: clock(now), jobs: qrSvg("https://shop.lynkomni.com/sample.shop/jobs", "shop.lynkomni.com/sample.shop/jobs", esc), digits: (n) => new Intl.NumberFormat(C.locale()).format(n), footer: look().powered });
  const tl = $("#till"); applyRoot(tl, W); tl.innerHTML = `<p>${esc(t("ss_board_help"))}</p>`;
}
/** Map walls (ts/src/mapwall.ts): the place for everyone, or the vehicles where no customer sees the screen. Sample streets and sample places. */
let WALL = new LiveMapWall(), SCENE: MpScene | null = null; const WCAN = new MapWallCanvas();
const near = (y: number, x: number): LocPlace => [MAP_WALL_SAMPLE.at[0] + y, MAP_WALL_SAMPLE.at[1] + x];
function scene(): MpScene { return (SCENE ??= new MpScene({ areas: [{ c: "land", rings: [[near(-900_000, -900_000), near(-900_000, 900_000), near(900_000, 900_000), near(900_000, -900_000)]] }], lines: MAP_WALL_SAMPLE.lines.map(([c, n, a, b, d, e]) => ({ c: c as MpRoadClass, pts: [near(a * 10, b * 10), near(d * 10, e * 10)], ...(n < 0 ? {} : { name: MAP_WALL_SAMPLE.names[n]! }) })) })); }
function wallSample(kind: string): void {
  WALL = new LiveMapWall(); const now = Date.now(), MIN = 60_000; WALL.here = near(0, 0);
  if (kind.startsWith("map")) { for (const [i, [k, y, x]] of ([["sample_shop", 900, 2100], ["ab_bay", -1700, -900], ["ss_board", 2500, -3200]] as const).entries()) WALL.place({ id: `s${i}`, name: t(k), at: near(y, x) }); return; }
  if (kind === "vehicles-locked") return; WALL.setPrivate(true, "owner"); if (kind === "vehicles-none") return;
  const u = (n: number, y: number, x: number, ago: number, moving: boolean, more: Partial<MwUnit> = {}): void => { WALL.take({ id: `v${n}`, subject: "asset", kind: "vehicle", name: `V${n}`, at: near(y, x), at_ms: now - ago * MIN, moving, ...more }, now); };
  u(1, 1200, 2500, 0, true); u(2, -2100, -1500, 1, true); u(3, 3000, -4200, 1, false, { since: now - 42 * MIN }); u(4, -3600, 5200, 25, true); u(5, 400, -2600, 0, true, kind === "vehicles-help" ? { help: true } : {});
  if (kind === "vehicles-many") for (let i = 6; i < 15; i++) u(i, 5200 - i * 640, i * 910 - 7600, 1, i % 2 === 0);
}
function wall(what: "map" | "vehicles"): void {
  const el = $("#screen"), now = Date.now(), L: MwLook = { t, icon: (id) => icon(id), clock, far: (m) => (m < 1000 ? new Intl.NumberFormat(C.locale(), { style: "unit", unit: "meter" }).format(Math.round(m / 10) * 10) : new Intl.NumberFormat(C.locale(), { style: "unit", unit: "kilometer", maximumFractionDigits: 1 }).format(m / 1000)), digits: (n) => new Intl.NumberFormat(C.locale()).format(n), place: t("ds_place"), now, online: S.online, footer: look().powered };
  el.innerHTML = what === "map" ? mwPlaceHtml(WALL, L) : mwUnitsHtml(WALL, L); WCAN.draw(el, scene(), S.dark ? "dark" : "standard", WALL, what === "map" ? "place" : "vehicles", now, L.digits);
  const tl = $("#till"); applyRoot(tl, W); tl.innerHTML = what === "map" ? `<p>${esc(t("mw_map"))}</p>` : mwPrivateHtml(WALL.private, true, t);
}
/** Is it real? on a wall: the code people scan to check something on their own phone. Nobody's result ever shows here. */
function checkWall(): void {
  const el = $("#screen"), a = "https://lynkomni.com/verify";
  el.innerHTML = `<header class="ab-head"><h2>${esc(t("sp_check"))}</h2><span>${esc(t("ds_place"))}</span><span class="ab-clock">${esc(clock(Date.now()))}</span></header><div class="ck-wall" data-wait-area data-shape="media">${qrSvg(a, a.slice(8), esc)}<div><p>${esc(t("sp_check_how"))}</p><p><strong translate="no"><bdi dir="ltr">${a.slice(8)}</bdi></strong></p></div></div><footer class="ab-foot">${look().powered}</footer>`;
  const tl = $("#till"); applyRoot(tl, W); tl.innerHTML = `<p>${esc(t("sp_check_kept"))}</p>`;
}
/** What the owner decided for this screen (ts/src/screenplan.ts): kept on the device, followed without internet. */
let PLAN = spNew();
const minuteNow = (): number => spMinuteAt(Date.now(), C.pack().tz);
/** The plan leads only once the owner made one; the review panel's own choice of a screen stays otherwise. */
function planLeads(): boolean {
  const called = QUEUE.tickets.some((x) => x.state === "called"), due = S.board === "in" || S.board === "out" ? AR.rows(Date.now(), S.board).some((r) => r.time - Date.now() < 3_600_000 && r.state !== "cancelled") : false, v = spNow(PLAN, minuteNow(), called || due);
  if (v === "rest") return true; if (PLAN.slots.length) S.board = v === "calls" ? "" : v === "board" ? "notices" : v; if ((S.board === "map" || S.board === "vehicles") && !WALL.here) wallSample(S.board); return false;
}
let REFIT: (() => void) | undefined;
/** Turning (owner, 2026-11-26): Upright or Sideways from the panel; the body takes its turned shape and the screen its layout. */
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tv"), screens: [$("#screen")], turn: spTurn(PLAN, S.turn, true), width: 724, sidewaysWidth: 460, shape: { width: 1920, height: 1080, device: "queue-display" } }, REFIT);
function draw(): void { drawScreen(); turnNow(); KW.after($("#screen")); }
function drawScreen(): void {
  const el = $("#screen"); DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.dataset["alone"] = "";
  QUEUE.tier = S.tier as AtTier; QUEUE.voice = S.second && S.second !== S.lang ? [S.lang, S.second] : [S.lang];
  const top = QUEUE.tickets.filter((x) => x.state === "called").sort((a, b) => (b.calledAt ?? 0) - (a.calledAt ?? 0))[0];
  SV.tier = S.tier as AtTier;
  if (classroom()) return;                                      // a class its teacher started comes before the plan and the calls
  if (S.vote) {   // LynkVote on the wall (ts/src/votewall.ts): a chamber, results night, the key ceremony; no ad ever beside it
    const L = { t, esc, icon: (id: string) => icon(id), num: (n: number) => new Intl.NumberFormat(C.locale()).format(n), pct: (bp: number) => new Intl.NumberFormat(C.locale(), { style: "percent", maximumFractionDigits: 1 }).format(bp / 10000), time: clock, clock: (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}` };
    el.innerHTML = `<header class="ab-head"><h2>${esc(t("ds_place"))}</h2><span></span><span class="ab-clock">${esc(clock(Date.now()))}</span></header>${VW.html(S.vote, t("vs_night"), L)}<footer class="ab-foot">${look().powered}</footer>`;
    const tl = $("#till"); applyRoot(tl, W); tl.innerHTML = VW.side(S.vote, L); return;
  }
  if (S.rates) {
    el.innerHTML = xbBoardView(boardRates(), "s1", boardHome(), boardLook(), S.page ?? 0, boardLines()) + (boardCount() > 1 && S.rates === "rates" ? `<div class="ds-keys"><button type="button" class="ghost" data-act="ds:page">${esc(t("ppl_sv_next"))}</button></div>` : "");
    const tl = $("#till"); applyRoot(tl, W); tl.innerHTML = `<p class="tname">${esc(t("xc_play"))}</p><div class="tbtns"><button type="button" data-act="ds:fresh">${esc(t("xc_b_rate"))}</button><button type="button" data-act="ds:old">${esc(t("xc_b_day"))}</button></div>`; return;
  }
  if (S.check !== undefined) {   // LynkCheck on the wall: the shop's check page to scan, and the counter's last answer; never a name or a figure
    const at = "shop.lynkomni.com/mamas.kitchen/check"; el.innerHTML = ckBoardHtml({ t, icon }, qrSvg(["https:", "", at].join("/"), t("kc_board"), esc), at, S.check || null);
    const tl = $("#till"); applyRoot(tl, W); tl.innerHTML = `<div class="tbtns">${["real", "cancelled", "not_real"].map((n) => `<button type="button" data-act="ds:said:${n}">${esc(t(`kc_r_${n}`))}</button>`).join("")}</div>`; return;
  }
  if (S.bet) {   // LynkBet's board inside the shop (blueprint 86): the operator's odds and results, a sample
    const now = Math.floor(Date.now() / 1000); el.innerHTML = bfBoardHtml(bfSample(() => now, 100, betAdultAge(null)), { t, hour: (x) => clock(x * 1000), online: () => S.online }, now); $("#till").innerHTML = ""; return;
  }
  if (planLeads()) { el.innerHTML = spRestHtml(clock(Date.now()), minuteNow()); return; }
  if (S.board === "notices") { notices(); return; }
  if (S.board === "check") { checkWall(); return; }
  if (S.board === "map" || S.board === "vehicles") { wall(S.board); return; }
  if (S.board) { arrivals(S.board); return; }
  if (S.poll) { el.innerHTML = svScreenView(SV, look()); const tl = $("#till"); applyRoot(tl, W); tl.innerHTML = `<div class="tbtns"><button type="button" data-act="ds:vote:5">5</button><button type="button" data-act="ds:vote:2">2</button></div>`; return; }
  el.innerHTML = quScreenView(QUEUE, look(), speakIn, pairCodeAt(Math.floor(Date.now() / 180_000)))
    + (signHtml(SIGN, !top) || band(top?.calledAt ?? null)) + `<div class="ds-keys"><button type="button" class="ghost" data-act="ds:again" ${top ? "" : "disabled"}>${esc(t("ds_say_again"))}</button><button type="button" class="ghost" data-act="ds:sound" aria-pressed="${S.sound}">${esc(t("ds_sound"))}: ${esc(t(S.sound ? "ppl_on" : "ppl_off"))}</button></div>`;
  const key = top ? `${top.id}:${top.calls}` : "";
  if (top && key !== S.said) chime(quVoice(QUEUE, top, t), W.htmlLang());
  S.said = key;
  const tl = $("#till"); if (S.room) return; applyRoot(tl, W); tl.innerHTML = quDriver(QUEUE, look());
}
function act(a: string): void {
  if (a.startsWith("ad:")) { (S.board ? STOP : SIGN).act(a); draw(); return; }
  const rm = rmAct(a, ROOM, TEACHER, SCREEN, COURSES, S.lang, rmSay); if (rm !== null) { RNOTE = rmNote(t, rm); draw(); return; }
  if (VW.act(a)) { draw(); return; }
  if (a.startsWith("qu:")) QUEUE.act(a, { online: S.online, partner: !S.realUser, pairCode, redraw: draw });
  else if (a === "ds:sound") S.sound = !S.sound;
  else if (a.startsWith("ab:")) abAct(a, AR, Date.now(), newId);
  else if (a === "ds:arsay") S.calls = "";
  else if (a === "ds:again") S.said = "";
  else if (a === "ds:page") S.page = (S.page ?? 0) + 1;
  else if (a === "ds:fresh" || a === "ds:old") { S.rates = a === "ds:old" ? "old" : "rates"; S.page = 0; }
  else if (a.startsWith("ds:said:")) S.check = a.slice(8);
  else if (a.startsWith("ds:vote:")) { const c = SV.sv(); if (c) SV.answer(c.id, "smartphone", { visit: { number: Number(a.slice(8)) } }, { online: S.online }); }
  draw();
}
function panel(): void {
  const langs = Object.keys(DATA.i18n);
  $("#panel").innerHTML = panelHtml(["online", "plan", "country", "dark", "lang", "turn"], S, W, C, { tiers: TIERS })
    + `<div class="ctl-extra"><label class="center"><span>${esc(t("ds_second_language"))}</span> <select data-kctl="second"><option value="">–</option>${langs.map((l) => `<option value="${esc(l)}" ${S.second === l ? "selected" : ""}>${esc(DATA.i18n[l]?.native ?? l)}</option>`).join("")}</select></label>
      <label><input type="checkbox" data-kctl="only" ${QUEUE.joinFrom === "only_at_the_place" ? "checked" : ""}> <span>${esc(t("ppl_qu_join_only_at_the_place"))}</span></label><label><input type="checkbox" data-kctl="ads" ${ADV.on ? "checked" : ""}> <span>${esc(t("ad_sponsored"))}</span></label></div>` + (PLAN.direction === "free" ? "" : `<p class="help">${esc(t("sp_locked"))}</p>`) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["waiting", "called", "two-called", "back-soon", "live-poll", "arrivals", "departures", "arrivals-many", "arrivals-none", "arrivals-silent", "notices", "notices-many", "notices-none", "advert", "arrivals-advert", "resting", "locked-upright", "by-the-clock", "map", "vehicles", "vehicles-many", "vehicles-help", "vehicles-none", "vehicles-locked", "check", "check-board", "check-answer", "bet-board", "chamber", "chamber-passed", "chamber-names", "night-start", "night", "night-all", "keys", "keys-ready", "rate-board", "rates-old", "class", "class-lesson", "class-clock", "class-question", "class-answer", "class-pause"], (k) => {
    PLAN = spNew(); delete S.rates; delete S.vote; if (["resting", "locked-upright", "by-the-clock"].includes(k)) { const m = minuteNow(); S.poll = false; S.board = ""; for (const c of QUEUE.counters) if (c.serving) QUEUE.finish(c.id, "served"); if (k === "resting") PLAN.rest = [m, (m + 60) % 1440]; if (k === "locked-upright") PLAN.direction = "upright"; if (k === "by-the-clock") { PLAN.slots = [{ view: "board", from: 0, until: 1440 }]; NOTES.items = []; } panel(); draw(); return; }
    { const c = ROOM.on(SCREEN); if (c) ROOM.close(TEACHER, c.id); RNOTE = ""; S.room = k.startsWith("class"); }
    if (S.room) { ADV.on = false; SIGN.stop(); STOP.stop(); S.poll = false; S.bet = false; S.check = undefined; S.board = ""; const go = (...a: string[]): void => { for (const x of a) rmAct(x, ROOM, TEACHER, SCREEN, COURSES, S.lang, rmSay); }; if (k !== "class") go("rm:open:fire"); if (k === "class-clock") go("rm:next", "rm:clock:5"); if (k === "class-question" || k === "class-answer") go("rm:ask:0"); if (k === "class-answer") { for (const [i, n] of [7, 21, 2].entries()) rmInput(`rm:hand:${i}`, String(n), ROOM, TEACHER, SCREEN); go("rm:reveal"); } if (k === "class-pause") go("rm:pause"); draw(); return; }
    if (/^(chamber|night|keys)/.test(k)) { ADV.on = false; SIGN.stop(); STOP.stop(); S.poll = false; S.board = ""; VW = new VoteWall(Date.now); VW.sample(k, t("vs_s_motion")); S.vote = k.split("-")[0] as VwView; draw(); return; }
    if (k === "check") { ADV.on = false; S.poll = false; S.board = "check"; draw(); return; }
    if (k === "map" || k.startsWith("vehicles")) { ADV.on = false; SIGN.stop(); STOP.stop(); S.poll = false; S.board = k === "map" ? "map" : "vehicles"; wallSample(k); draw(); return; }
    ADV.on = k.endsWith("advert"); SIGN.stop(); STOP.stop(); if (ADV.on) { S.tier = "free"; SIGN.show(); STOP.show(); panel(); }
    if (k === "advert") k = "waiting"; if (k === "arrivals-advert") { S.poll = false; S.board = "in"; arrivalsSample("arrivals-few"); draw(); return; }
    if (k.startsWith("notices")) { S.poll = false; S.board = "notices"; S.many = k === "notices-many"; noticesSample(S.many); if (k === "notices-none") { NOTES.items = []; NOTES.add({ kind: "news", title: "-", text: "", from: today(), until: "" }, OWNER, Date.now(), today()); NOTES.items[0]!.off = true; } draw(); return; }
    S.poll = false; S.board = k === "departures" ? "out" : k.startsWith("arrivals") ? "in" : ""; if (S.board) { arrivalsSample(k); draw(); return; }
    S.poll = k === "live-poll"; S.bet = k === "bet-board"; S.check = k === "check-board" ? "" : k === "check-answer" ? "real" : undefined; S.page = 0; if (k === "rate-board") S.rates = "rates"; else if (k === "rates-old") S.rates = "old"; else delete S.rates;
    for (const c of QUEUE.counters) { if (c.serving) QUEUE.finish(c.id, "served"); QUEUE.counterState(c.id, "open"); }
    while (QUEUE.waiting().length < 4) QUEUE.issue("SRV", false, "reception");
    const [c1, c2] = QUEUE.counters;
    if (c1 && k !== "waiting") QUEUE.callNext(c1.id);
    if (c2 && k === "two-called") QUEUE.callNext(c2.id);
    if (c2 && k === "back-soon") QUEUE.counterState(c2.id, "paused");
    draw();
  });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  $("#panel").addEventListener("change", (e) => {
    const el = e.target as HTMLInputElement & HTMLSelectElement;
    if (el.dataset["kctl"] === "second") { S.second = el.value; draw(); return; }
    if (el.dataset["kctl"] === "ads") { ADV.on = el.checked; SIGN.stop(); STOP.stop(); if (ADV.on) { SIGN.show(); STOP.show(); } draw(); return; }
    if (el.dataset["kctl"] === "only") { QUEUE.joinFrom = el.checked ? "only_at_the_place" : "anywhere"; draw(); return; }
    if (DEV.change(el)) return;
    if (panelChange(el, S, DATA, { tiers: TIERS })) panel(); NOTES.items = []; draw();
  });
  $("#till").addEventListener("input", (e) => { const el = e.target as HTMLInputElement, r = rmInput(el.dataset["in"] ?? "", el.value, ROOM, TEACHER, SCREEN); if (r !== null) RNOTE = rmNote(t, r); });
  $("#till").addEventListener("change", (e) => { const el = e.target as HTMLInputElement; if (el.dataset["in"]?.startsWith("rm:")) { draw(); return; } if (el.dataset["in"] !== "mw:private") return; if (el.checked) wallSample("vehicles"); else WALL.setPrivate(false, "owner"); draw(); });
  document.addEventListener("keydown", (e) => { if (DEV.key(e)) return; });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (!reducedMotion() && S.ticks % 15 === 0 && document.querySelector("#screen .flash") || S.ticks % (S.vote === "chamber" ? 3 : S.board || S.rates || S.vote ? 10 : ROOM.on(SCREEN)?.ends ? 2 : 30) === 0 && !S.poll && !document.activeElement?.closest("#screen, #till")) draw(); if (S.rates === "rates" && S.ticks % 25 === 0 && boardCount() > 1) { S.page = (S.page ?? 0) + 1; draw(); } }, 400);
  REFIT = fitRig($("#rig"), 724); turnNow();
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
