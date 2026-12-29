/** The public status page (build section 6, LynkStatus): what anyone sees at status.lynkomni.com, with no account. How every
 *  service is for the reader's country, what is happening now with each dated update and what still works, planned work, and every
 *  service A to Z with its last 90 days. Everything comes from the working engine (ts/src/statuslive.ts) and is drawn by the shared
 *  view (ts/src/statusview.ts); the page holds no state of its own. An incident shows only after a person confirmed it. Tell me about
 *  this uses free ways only (in the app, push, email), never a text or a call. Offline, the page keeps the last status it received
 *  and says so. The sample incidents here are labelled Sample where staff wrote free text. */
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, pageWaiting, panelChange, panelHtml, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark } from "../../../ts/src/brand.js";
import { LiveStatus } from "../../../ts/src/statuslive.js";
import type { StFollow } from "../../../ts/src/statuslive.js";
import { scorecard, scReview } from "../../../ts/src/scorelive.js";
import { checkReportHtml } from "../../../ts/src/checkreport.js";
import type { CtReport } from "../../../ts/src/checktrust.js";
import type { ScPromise } from "../../../ts/src/scorelive.js";
import { STATUS_SERVICES } from "../../../ts/src/status.generated.js";
import { StatusSignals } from "../../../ts/src/statussignals.js";
import { statusAct, statusPageHtml } from "../../../ts/src/statusview.js";
import type { StuLook, StuState } from "../../../ts/src/statusview.js";
import { wireNotices } from "../../../ts/src/errorbox.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";

import { LiveSwitches, swLookAgain } from "../../../ts/src/switches.js";
import { maintenanceHtml } from "../../../ts/src/maintview.js";
import { nameById } from "../../../ts/src/names.js";

declare const DATA: Build;
type Stage = "normal" | "investigating" | "identified" | "monitoring" | "resolved" | "reviewed" | "planned" | "in_progress" | "running_late" | "elsewhere" | "following" | "yearly_report" | "health_open" | MtStage;
/** What a person meets at a service that is switched off (owner, 29 December 2026): the maintenance page, at that service's own address. */
type MtStage = "maintenance" | "maintenance_look" | "maintenance_late" | "maintenance_website" | "maintenance_all" | "maintenance_over";
const MT: Readonly<Record<MtStage, { what: string; at: string }>> = { maintenance: { what: "booking", at: "shop.lynkomni.com/explore/bookings" }, maintenance_look: { what: "files", at: "app.lynkomni.com/files" }, maintenance_late: { what: "booking", at: "shop.lynkomni.com/explore/bookings" }, maintenance_website: { what: "website", at: "lynkomni.com/pricing" }, maintenance_all: { what: "everything", at: "lynkomni.com" }, maintenance_over: { what: "booking", at: "shop.lynkomni.com/explore/bookings" } };
let MT_TOLD = false;
const STAGES: readonly Stage[] = ["normal", "investigating", "identified", "monitoring", "resolved", "reviewed", "planned", "in_progress", "running_late", "elsewhere", "following", "yearly_report", "health_open", "maintenance", "maintenance_look", "maintenance_late", "maintenance_website", "maintenance_all", "maintenance_over"];
const S: PanelState & { stage: Stage; ticks: number } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", stage: "identified", ticks: 0 };
const V: StuState = { account: "reader", open: "", asking: "", online: true, at: 0, figures: [] };
const KEPT: StFollow[] = [];                  // what the reader follows, kept while the sample is rebuilt
let LAST: LiveStatus | null = null;           // the last status this device received (shown offline)
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const WAIT = new PageWait();
const NOW = Math.floor(Date.now() / 60000), DAY = 1440;
const fmt = (ms: number, o: Intl.DateTimeFormatOptions): string => { try { return new Intl.DateTimeFormat(C.locale(), { timeZone: C.pack().tz, ...o }).format(ms); } catch { return new Date(ms).toISOString().slice(0, 16).replace("T", " "); } };
const sameDay = (a: number, b: number): boolean => fmt(a * 60000, { year: "numeric", month: "2-digit", day: "2-digit" }) === fmt(b * 60000, { year: "numeric", month: "2-digit", day: "2-digit" });
/** A country's name in the reader's language (the neutral sample keeps its own word), as the panel's chooser shows it. */
function placeName(code: string): string {
  const p = DATA.packs[code]; if (!p) return code;
  if (p.sample) return t("sample_country");
  try { return new Intl.DisplayNames([W.htmlLang()], { type: "region" }).of(code) ?? p.name; } catch { return p.name; }
}
const look = (): StuLook => ({ t, esc, icon, lang: W.htmlLang(), country: C.pack().code, countryName: placeName(C.pack().code),
  time: (m) => fmt(m * 60000, sameDay(m, NOW) ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
  date: (d) => fmt(d * DAY * 60000 + 720 * 60000, { day: "numeric", month: "short", year: "numeric" }),
  countryOf: placeName,
  month: (m) => fmt(Date.parse(`${m}-15T12:00:00Z`), { month: "long", year: "numeric" }),
  ms: (n) => new Intl.NumberFormat(C.locale(), { style: "unit", unit: "millisecond", unitDisplay: "long" }).format(n) });

/** The sample status up to a stage, written through the engine's own checks by sample staff: the page holds no step of its own. */
function sample(stage: Stage): LiveStatus {
  const st = new LiveStatus({ lead: "status_lead", eng: "engineer_on_call", probe: "signal" }, NOW - 30 * DAY);
  const here = C.pack().code, other = DATA.packOrder.find((c) => c !== here) ?? here;
  // history every stage shares: an old incident and a finished piece of planned work
  const old = st.suggest("probe", { kind: "sync_late", services: ["pos", "stock"], countries: [], partner: "", state: "partly_down", at: NOW - 20 * DAY }).id ?? "";
  st.confirm("eng", old, NOW - 20 * DAY + 3); st.update("eng", old, "resolved", NOW - 20 * DAY + 40);
  const done = st.plan("lead", { services: ["pos", "acc"], countries: [], from: NOW - 9 * DAY, to: NOW - 9 * DAY + 60 }, NOW - 12 * DAY).id ?? "";
  st.begin("eng", done, NOW - 9 * DAY); st.finish("eng", done, NOW - 9 * DAY + 55);
  const steps = ["investigating", "identified", "monitoring", "resolved"] as const, at = steps.indexOf(stage as (typeof steps)[number]);
  if (at >= 0 || stage === "elsewhere" || stage === "following") {
    const id = st.suggest("probe", { kind: "payments_waiting", services: ["pos", "inv"], countries: [stage === "elsewhere" ? other : here], partner: "payments", state: "partly_down", at: NOW - 50 }).id ?? "";
    st.confirm("eng", id, NOW - 46);
    if (at >= 1 || stage === "elsewhere") st.update("eng", id, "identified", NOW - 30);
    if (at >= 2) st.update("eng", id, "monitoring", NOW - 12, "slow");
    if (at >= 3) st.update("eng", id, "resolved", NOW - 3);
  }
  if (stage === "reviewed") {
    const id = st.suggest("lead", { kind: "sign_in", services: ["pos", "acc", "crm"], countries: [], partner: "", state: "down", at: NOW - 600 }).id ?? "";
    st.confirm("lead", id, NOW - 596); st.update("eng", id, "identified", NOW - 570); st.update("eng", id, "resolved", NOW - 525);
    st.review("lead", id, { cause: t("stu_x_cause"), effect: t("stu_x_effect"), done: t("stu_x_done"), changes: t("stu_x_changes") }, NOW - 60);
  }
  if (stage === "planned") st.plan("lead", { services: ["chat", "files"], countries: [], from: NOW + 3 * DAY, to: NOW + 3 * DAY + 120 }, NOW - 5);
  if (stage === "in_progress" || stage === "running_late") {
    const late = stage === "running_late", from = late ? NOW - 200 : NOW - 20;
    const id = st.plan("lead", { services: ["chat", "files"], countries: [], from, to: from + 120 }, from - 3 * DAY).id ?? "";
    st.begin("eng", id, from);
  }
  for (const f of KEPT) st.follow(f.account, f.scope, f.id, f.channel, f.since ?? 0);
  return st;
}
/** Sample promises for the review only (the page's note says Sample): on the real page they come from the support, safety and wrong-answer desks. */
function samplePromises(id: string, n: number, missed: number): ScPromise[] {
  return Array.from({ length: n }, (_, i) => ({ id: `${id}${i}`, due: NOW - 60 - Math.floor((i * 29 * DAY) / n), kept: i % 17 >= missed }));
}
/** A sample of LynkCheck's yearly report (services/check_trust.py in real use); the page shows it only once a year has been made public. */
const YEAR: CtReport = { year: 2026, checks: { people: { passed: 41_200, not_passed: 2_310, look: 640 }, businesses: { passed: 5_120, not_passed: 402, look: 88 }, documents: { passed: 18_900, not_passed: null, look: null } }, wrong: { asked: 212, changed: 31, in_time: 205 }, stolen: 9,
  authority: { total: { received: 10, answered: 6, refused: null }, countries: { KE: null, RW: null } }, fairness: { looked: 6, mended: 4 } };
const report = (): string => (S.stage === "yearly_report" ? checkReportHtml({ t, esc, lang: C.locale(), country: placeName }, YEAR, { edition: 1, reason: "", day: Math.floor(NOW / DAY) }) : "");
function maintenance(k: MtStage, logo: string): string {
  const X = new LiveSwitches({ rui: "status_lead", yan: "engineer_on_call" }, STATUS_SERVICES.map((x) => x.id)), m = MT[k], from = k === "maintenance_late" ? NOW - 95 : NOW - 15;
  X.switch({ by: "rui", what: m.what, to: k === "maintenance_look" ? "look" : "off", why: t("sw_why_hint"), minutes: 60 }, from); X.answer(m.what, "yan", true, from);
  const p = k === "maintenance_over" ? null : X.page(m.what === "everything" ? "website" : m.what, C.pack().code, NOW);
  return `<div class="urlbar">${icon("ui-lock")}<span class="u">${esc(m.at)}</span></div><div class="tbody" data-again="${swLookAgain(500)}">${maintenanceHtml(p, MT_TOLD, S.online, { t, esc, icon, logo, time: look().time, name: (id) => (id === "website" || id === "everything" ? "LynkOmni" : nameById(id) ?? id) })}</div>`;
}
function page(): string {
  const st = S.online || !LAST ? sample(S.stage) : LAST;
  if (S.online) LAST = st;
  V.online = S.online; V.at = NOW; V.health = S.stage === "health_open" ? ["record", "send_prescription", "video"] : (DATA as unknown as { healthParts?: Record<string, string[]> }).healthParts?.[C.pack().code] ?? [];
  // sample readings for opening a page; the other two stay not measured, as on the real page before its first five measurements
  const G = new StatusSignals(st); [820, 640, 910, 700, 760].forEach((ms, i) => G.measure("page_open", ms, NOW - 9 + i)); V.figures = G.figures(NOW);
  V.score = scorecard({ support: samplePromises("support", 40, 2), safety: samplePromises("safety", 12, 1), wrong: samplePromises("wrong", 4, 0), review: scReview(st, NOW) }, st, STATUS_SERVICES.map((x) => x.id), NOW);
  const logo = brandMark(DATA.brand.places, "web-header", S.dark, "tlogo", 96);
  if (S.stage in MT) return maintenance(S.stage as MtStage, logo);
  return `<div class="urlbar">${icon("ui-lock")}<span class="u">status.lynkomni.com</span></div><div class="tbody">
    <div class="thead">${logo}</div><h1>${esc(t("stu_heading"))}</h1>
    <div class="twait" data-wait-area data-shape="list">${statusPageHtml(st, look(), V)}${report()}</div>${appShortFooter(C)}</div>`;
}
function draw(): void {
  const el = $("#screen"), body = el.querySelector(".tbody"), top = body ? body.scrollTop : 0;
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = page();
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned);   // TURN UPDATE 76.8
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  const a = document.getElementById("address"); if (a) a.textContent = S.stage in MT ? MT[S.stage as MtStage].at : "status.lynkomni.com";
  const again = el.querySelector(".tbody"); if (again) again.scrollTop = top;      // opening a service keeps the reader's place
  wireNotices(el);
  pageWaiting(WAIT, S, el, t, draw);                                               // PLACEHOLDER UPDATE 83: the page waits well on a first open
}
function act(a: string): void {
  if (a === "mt:tell") { MT_TOLD = true; LOG.emit("status.followed", { what: MT[S.stage as MtStage]?.what ?? "" }, "server"); draw(); return; }
  if (a === "mt:status") { S.stage = "in_progress"; draw(); return; }
  if (!a.startsWith("stu:")) return;
  const st = LAST ?? sample(S.stage), before = st.follows.length;
  if (!statusAct(st, V, a)) return;
  if (st.follows.length !== before || a.startsWith("stu:stop:")) { KEPT.length = 0; KEPT.push(...st.follows); }   // the way and the thing followed; the contact itself stays in the vault
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STAGES, (k) => { S.stage = (STAGES as readonly string[]).includes(k) ? (k as Stage) : "normal"; V.open = ""; V.asking = ""; MT_TOLD = false; KEPT.length = 0; if (k === "following") KEPT.push({ account: V.account, scope: "service", id: "pos", channel: "push", since: 0 }, { account: V.account, scope: "service", id: "acc", channel: "email", since: 0 }, { account: V.account, scope: "country", id: C.pack().code, channel: "bell", since: 0 }); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  $("#panel").addEventListener("change", (e) => { if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); draw(); fitToWidth($("#rig"), S.turn === "sideways" ? 800 : Number($("#rig").dataset["width"]) || 400); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 400);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);

/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
