/** LynkMotion tracker phone (build section 7B; LOCATION UPDATE, master blueprint section 91, emulator motion.tracker_phone). A
 *  worker's own phone used as the tracker. The worker agrees first; the position is kept only during the shift, only for the
 *  owner and managers, and sharing stops in one tap. The phone reports often when moving, less when still and less again on a
 *  low battery; positions made offline are kept on the phone and sent when a link exists; a position that makes no sense is
 *  left out and a rough one is kept and marked. All of it comes from the real rules (ts/src/location.ts). A position is never
 *  in an event, never shown on this page as a place, and never shown to a customer. A child is never tracked. Sample data only. */
import { alertNoteHtml } from "../../../ts/src/alertcard.js";
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { sfyPhoneHtml } from "../../../ts/src/safetysayparts.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, newId, panelChange, panelHtml, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { designedState, panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { pmWorkSays } from "../../../ts/src/permissions.js";
import { locBatterySays, locJoin, locMayStore, locReportEvery } from "../../../ts/src/location.js";
import type { LocFix } from "../../../ts/src/location.js";
import { LiveSentry } from "../../../ts/src/sentrylive.js";
import { LiveSos } from "../../../ts/src/sentryin.js";
import { LiveKnock } from "../../../ts/src/crashsense.js";
import type { KnAsk } from "../../../ts/src/crashsense.js";
import { mlCrash } from "../../../ts/src/movelinks.js";
import { LiveTeams } from "../../../ts/src/outteams.js";
import { GUARDING } from "../../../ts/src/guarding.generated.js";


declare const DATA: Build;
const S: PanelState & { moving: boolean; battery: number; said: string; ticks: number; asked: boolean; say: "" | "asks" | "practice" | "read"; said_n: number | null; say_read: boolean; say_went: boolean; safe: "" | "safe" | "need_help"; went: boolean; sos: "" | "count" | "waiting" | "gone"; sosAt: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", moving: true, battery: 80, said: "", ticks: 0, asked: false, say: "", said_n: null, say_read: false, say_went: false, safe: "", went: false, sos: "", sosAt: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): the worker signs in with their own PIN. 8642 is the sample duress PIN: the phone
 *  looks the same but shows no figures, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "d1", name: "Jean", role: "rider", pin: "1357", duress: "8642" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "motion-tracker-phone", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

/** Agreeing and being on shift belong to the person signed in with their own PIN: nobody agrees or starts a shift for someone
 *  else. Nothing is shared until that person agrees, and neither is ever kept for Back (going back never switches sharing on). */
const AGREED = new Set<string>(), ON_SHIFT = new Set<string>();
const WORKER = "d1";                                                 // the sample positions below are this worker's
const me = (): string => GATE.me()?.person ?? "";

// ---- the real rules of the location core (ts/src/location.ts), with sample positions that never leave this page
const now = (): number => Math.floor(Date.now() / 1000);
const KEEP_S = 30 * 86_400;
let FIXES: LocFix[] = [];
function seed(): void {
  const t0 = now(); FIXES = [];
  for (let i = 0; i < 12; i++) FIXES.push({ device: "p1", seq: i + 1, t: t0 - (12 - i) * 30, lat: 0, lon: i * 300, acc_m: 12, speed_mms: 8000 });
  FIXES.push({ device: "p1", seq: 13, t: t0 + 9000, lat: 0, lon: 3900, acc_m: 12 });            // from the future: refused
  FIXES.push({ device: "p1", seq: 14, t: t0 - 5, lat: 0, lon: 4200, acc_m: 900 });              // very rough: kept and marked as uncertain
}
/** What the phone itself allows, the choice in the panel's samples: always, only while the page is open, or not at all. */
let SCOPE: "always" | "while_using" | "none" = "always";
/** The first thing that is missing before a position may be kept (PERMISSIONS UPDATE 109, at work), and the location core's own say. */
const says = () => pmWorkSays(KIT.access.location === true, AGREED.has(me()), ON_SHIFT.has(me()), SCOPE);
const may = (): boolean => ["yes", "only_while_open"].includes(says()) && locMayStore("worker", { consent: AGREED.has(me()), on_shift: ON_SHIFT.has(me()) }) === "yes";
const every = (): number => locReportEvery("plus", S.moving, S.battery);
const PATH = "/motion";

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: "home", title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [{ id: "home", kind: "action", title: t("title"), act: "home" }],
  account: () => sampleAccount(t, GATE.role() || "rider", ["rider", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

/** A message from LynkSentry (ts/src/safetysay.ts): read or answered by the person signed in; the business gets totals only. */
function sayPart(): string {
  if (!S.say) return ""; const answers = t("sy_answers_eg").split(/[,،、,]/).map((x) => x.trim()), wait = S.said_n !== null || S.say_read;
  return sfyPhoneHtml({ t, esc: (s) => esc(String(s)), shop: t("sample_shop"), words: { text: t("sy_text_eg"), answers: S.say === "read" ? [] : answers }, practice: S.say === "practice", said: S.said_n, read: S.say_read, waits: wait && !S.say_went, note: (level, text) => noticeHtml(t, { level, text }) });
}
/** "Are you safe?" (LynkSentry; services/safe_checks.py for_person and answer): asked of everyone in a place, answered by the person
 *  signed in, with or without sharing a position. The answer waits on the phone without internet and is never shown as sent before it is. */
function safeAsk(): string {
  if (!S.asked) return "";
  const both = (["safe", "need_help"] as const).filter((x) => x !== S.safe).map((x) => `<button class="${x === "need_help" ? "danger" : "primary"}" data-act="answer:${x}">${esc(t(x === "safe" ? "mtp_sc_safe" : "mtp_sc_help"))}</button>`).join("");
  const said = !S.safe ? "" : S.went ? (S.safe === "safe" ? noticeHtml(t, { level: "success", text: t("mtp_sc_said_safe") }) : alertNoteHtml(t, { word: "sos", text: t("mtp_sc_said_help") })) : noticeHtml(t, { level: "warning", text: t("mtp_sc_wait") });
  return `<section class="mcard ask" aria-labelledby="scq"><h2 id="scq">${esc(t("mtp_sc_title"))}</h2><p>${esc(t("mtp_sc_text", { shop: t("sample_shop"), place: "Depot 1" }))}</p>${said}${S.safe ? `<p>${esc(t("mtp_sc_change"))}</p>` : ""}<div class="mgrid">${both}</div></section>`;
}
// ---- an SOS (LynkSentry; ts/src/sentryin.ts LiveSos, catalog/protection.v1.json sos): from this phone at any time, signed in with the
// own PIN, with or without sharing a position. A few seconds to take it back, then it goes by every way that works. A quiet one
// leaves nothing on the screen. "I am safe" locks the phone and asks for the person's own PIN; the duress PIN looks the same.
const PEOPLE = [{ id: "o1", role: "owner" }, { id: "m1", role: "manager" }, { id: "d1", role: "driver" }], SOS_ID = newId();
let DESK = new LiveSentry(PEOPLE, now), SOS = new LiveSos(DESK), sosWho = "", sosQuiet = false, sayingSafe = false;
function freshSos(): void { DESK = new LiveSentry(PEOPLE, now); DESK.chain = ["m1", "o1"]; SOS = new LiveSos(DESK); S.sos = ""; sosWho = ""; sosQuiet = false; sayingSafe = false; }
function sendSos(quiet: boolean): void {
  if (S.sos !== "count") return;
  sosWho = me(); sosQuiet = quiet; S.sosAt = now();
  if (S.online) goSos(); else S.sos = quiet ? "" : "waiting";
  if (!S.online && quiet) quietWaits = true;
}
let quietWaits = false;
function goSos(): void {
  quietWaits = false; SOS.press({ source: "phone", from: sosWho, t: S.sosAt, way: "internet", quiet: sosQuiet }); S.sos = sosQuiet ? "" : "gone";
  LOG.emit("ProtectionAlertRaised", { alert_id: newId(), subject_id: SOS_ID, alert: "sos", level: "urgent" });
}
function sosPart(): string {
  if (S.sos === "count") return `<section class="mcard ask" aria-live="polite" aria-labelledby="soq"><h2 id="soq">${esc(t("mtp_so_count", { n: Math.max(0, GUARDING.sos.countdown_s - (now() - S.sosAt)) }))}</h2><p>${esc(t("mtp_so_quiet_how"))}</p>
    <div class="mgrid"><button class="danger" data-act="sos:now">${esc(t("mtp_so_now"))}</button><button class="secondary" data-act="sos:quiet">${esc(t("mtp_so_quiet"))}</button><button class="secondary" data-act="sos:cancel">${esc(t("cancel"))}</button></div></section>`;
  const mine = sosWho === me(), seen = mine ? SOS.seen(sosWho) : null;
  if (mine && S.sos === "waiting") return `<section class="mcard ask">${alertNoteHtml(t, { word: "sos", text: t("mtp_so_wait") })}</section>`;
  if (mine && S.sos === "gone" && seen) return `<section class="mcard ask" aria-labelledby="sos1"><h2 id="sos1">${esc(t("mtp_so_sent", { n: seen.told }))}</h2>${seen.has ? `<p>${esc(t("mtp_so_has"))}</p>` : ""}<p>${esc(t("mtp_so_call"))}</p><div class="mgrid"><button class="primary" data-act="sos:safe">${esc(t("mtp_sc_safe"))}</button></div><p>${esc(t("mtp_so_pin"))}</p></section>`;
  return `<div class="mgrid"><button class="danger" data-act="sos:ask">${esc(t("mtp_so_ask"))}</button></div>`;
}
/** Back from the lock after "I am safe": only the same person's PIN counts, and the page is the same for the duress PIN. */
function saidSafe(): void {
  if (!sayingSafe || !GATE.open) return;
  sayingSafe = false;
  if (me() !== sosWho) return;
  SOS.safe(sosWho, GATE.limited ? "duress" : "own"); S.sos = "";
}
// ---- sent out with a team (LynkSentry; ts/src/outteams.ts LiveTeams, catalog/protection.v1.json teams): the person agrees first, then
// says "I am fine" at set times and "I am back". Only the time is kept. Without internet the answer waits with the time it was pressed.
// Under the duress PIN the page looks the same, but the answer is not taken as real.
let OUT = new LiveTeams(DESK), outId = "", outSaid = 0, outWaits: { what: "fine" | "back"; t: number } | null = null, shift = 0;
const outNow = (): number => now() - shift;
/** The sample: Jean is asked to go with Paul. `ago` is how long ago they left; 0 means Jean has not agreed yet. */
function freshOut(ago: number | null): void {
  const desk = new LiveSentry(PEOPLE, outNow); desk.chain = ["m1", "o1"]; OUT = new LiveTeams(desk); outId = ""; outSaid = 0; outWaits = null; shift = ago ?? 0;
  if (ago === null) return;
  outId = OUT.plan("m1", { kind: "vote", carry: "ballots", place: t("mtp_te_eg"), people: ["d1", "p3"], every_s: 3600, back_by: outNow() + 28_800 }).id ?? "";
  OUT.agree(outId, "p3"); if (ago) { OUT.agree(outId, "d1"); OUT.leave(outId, "m1"); }
  shift = 0; OUT.tick();
}
function sayOut(what: "fine" | "back"): void {
  const at = now(); outSaid = at;
  if (GATE.limited) return;
  if (S.online) OUT.say(outId, me(), what, "app", at); else outWaits = { what, t: at };
}
function outPart(): string {
  const x = OUT.team(outId), m = x?.members.find((y) => y.id === me());
  if (!x || !m) return "";
  const card = (title: string, body: string): string => `<section class="mcard ask" aria-labelledby="teq"><h2 id="teq" dir="auto">${esc(title)}</h2>${body}</section>`;
  const rule = may() ? "" : `<p>${esc(t("mtp_te_rule"))}</p>`;                     // while the person shares their position, this would mislead
  if (m.agreed === null) return card(t("mtp_te_ask", { shop: t("sample_shop"), place: x.place, name: "Paul" }), `${rule}<div class="mgrid"><button class="primary" data-act="out:agree">${esc(t("mtp_te_yes"))}</button></div>`);
  if (x.left === null) return "";
  if (m.back !== null) return card(t("mtp_te_done"), "");
  const st = OUT.state(outId, m.id), due = OUT.due(outId, m.id)!, said = outSaid && (outWaits || st === "fine" || GATE.limited) ? noticeHtml(t, { level: outWaits ? "warning" : "success", text: outWaits ? t("mtp_te_wait") : t("mtp_te_said", { time: C.clock(outSaid * 1000) }) }) : "";
  const now_ = said ? "" : st === "late" || st === "urgent" ? alertNoteHtml(t, { word: "take_care", text: t("mtp_te_late", { time: C.clock(m.heard.at(-1)!.t * 1000) }) }) : st === "due" ? noticeHtml(t, { level: "warning", text: t("mtp_te_due") }) : "";
  return card(t("mtp_te_out", { place: x.place }), `${said}${now_}${st === "fine" ? `<p><strong>${esc(t("mtp_te_by", { time: C.clock(due * 1000) }))}</strong></p>` : ""}${rule}
    <div class="mgrid"><button class="primary" data-act="out:fine">${esc(t("mtp_te_fine"))}</button><button class="secondary" data-act="out:back">${esc(t("mtp_te_back"))}</button>${S.online ? `<button class="secondary wide" data-act="out:longer">${esc(t("mtp_te_longer"))}</button>` : ""}</div>`);
}
function home(): string {
  const shop = t("sample_shop");
  if (!AGREED.has(me())) return `<h2>${esc(t("mtp_agree_title"))}</h2><section class="mcard" aria-label="${esc(t("mtp_agree_title"))}"><ul class="facts" data-order="fixed" data-why="steps">
      <li>${icon("ui-check")}<span>${esc(t("mtp_agree_1"))}</span></li><li>${icon("ui-check")}<span>${esc(t("mtp_agree_2", { shop }))}</span></li><li>${icon("ui-check")}<span>${esc(t("mtp_agree_3"))}</span></li><li>${icon("ui-check")}<span>${esc(t("mtp_agree_4"))}</span></li></ul></section>
    <div class="mgrid"><button class="primary" data-act="agree">${esc(t("mtp_agree"))}</button></div>${appShortFooter(C)}`;
  const on = may(), why = says(), joined = locJoin(me() === WORKER ? FIXES : [], "vehicle", now(), KEEP_S), marked = joined.kept.filter((k) => k.state !== "ok").length;
  const figures = on && !GATE.limited ? `<section class="mcard" aria-label="${esc(t("mtp_on", { shop }))}"><p>${esc(t(S.moving ? "mtp_moving" : "mtp_still"))} · ${esc(t("mtp_pace", { n: every() }))}</p><p>${esc(t("mtp_batt", { n: S.battery }))}</p>
      <p>${esc(S.online ? t("mtp_sent", { n: joined.kept.length }) : t("mtp_kept", { n: joined.kept.length }))}</p>${marked ? `<p>${esc(t("mtp_marked", { n: marked }))}</p>` : ""}${joined.refused.length ? `<p>${esc(t("mtp_left", { n: joined.refused.length }))}</p>` : ""}</section>` : "";
  const batt = !on ? "" : S.said === "last_message" ? noticeHtml(t, { level: "warning", text: t("mtp_last") }) : S.said ? noticeHtml(t, { level: "warning", text: t("mtp_low") }) : "";
  return `<h2>${esc(t(on ? "mtp_on" : "mtp_off", { shop }))}</h2>${why === "off_shift" ? `<p>${esc(t("mtp_why_shift"))}</p>` : why === "device_off" ? noticeHtml(t, { level: "info", text: t("mtp_dev_off") }) : why === "phone_refused" ? noticeHtml(t, { level: "warning", text: t("mtp_refused") }) : why === "only_while_open" ? noticeHtml(t, { level: "info", text: t("mtp_open_only") }) : ""}${batt}${figures}
    <div class="mgrid"><button class="primary" data-act="${ON_SHIFT.has(me()) ? "end" : "start"}">${esc(t(ON_SHIFT.has(me()) ? "mtp_end" : "mtp_start"))}</button><button class="secondary" data-act="stop">${esc(t("mtp_stop"))}</button></div>
    <p class="hint">${esc(t("mtp_agree_2", { shop }))}</p>${knockSwitch()}${appShortFooter(C)}`;
}

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "motion.tracker_phone", "Tracker phone", { short_side: 390, touch: true, camera: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.access.location = true;                // the sample: a manager switched location on for this phone (This device's access)
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
// ---- "Are you OK?" after a crash (LynkSentry; ts/src/crashsense.ts LiveKnock, catalog/protection.v1.json crash): the phone feels a hard
// knock while its owner drives, asks for a minute, and calls for help when nobody answers. The question stands over the lock, because a
// phone locks itself while somebody drives and nobody types a PIN after a crash. The sample readings below are made up.
let KNOCK: LiveKnock, knockDesk = new LiveSentry(PEOPLE, now), knockWho = "", knockShown = false;
const knockIncident = (a: KnAsk) => knockDesk.incidents.find((i) => i.alarms.some((x) => x.id === `crash:${a.id}`));
function freshKnock(on: boolean): void {
  knockDesk = new LiveSentry(PEOPLE, now); knockDesk.chain = ["m1", "o1"]; knockWho = me(); knockShown = false;
  KNOCK = new LiveKnock({
    raise: (a) => { if (!S.online || !mlCrash(knockDesk, { id: a.id, about: knockWho, t: Math.floor(a.t / 1000), answered_ok: false }).ok) return false; LOG.emit("ProtectionAlertRaised", { alert_id: newId(), subject_id: SOS_ID, alert: "crash", level: "urgent" }); return true; },
    fine: (a) => { const i = knockIncident(a); return S.online && i !== undefined && knockDesk.heard(i.id, knockWho).ok; },
  });
  KNOCK.turn(on);
}
/** The sample crash: twenty seconds at 50 km an hour, one hard knock, six seconds standing still. `ago_s`: how long ago it asked. */
function sampleKnock(ago_s: number): void {
  const end = Date.now() - ago_s * 1000; let at = end - 26_200;
  for (let i = 0; i < 131; i++) { at += 200; KNOCK.read({ t: at, pull: i === 100 ? 6_000 : 1_000, speed_mms: i <= 100 ? 13_900 : 0 }); }
  knockShown = true; KNOCK.tick(Date.now());
}
function knockPart(): string {
  const a = knockShown && KNOCK ? KNOCK.asks.at(-1) : undefined; if (!a) return "";
  const card = (body: string): string => `<section class="mcard ask" aria-live="polite" aria-labelledby="knq"><h2 id="knq">${esc(t("mtp_cr_title"))}</h2>${body}</section>`, fine = `<button class="primary" data-act="knock:fine">${esc(t("mtp_te_fine"))}</button>`;
  if (a.what === "asking") return card(`<p>${esc(t("mtp_cr_text", { n: Math.max(0, Math.ceil((a.until - Date.now()) / 1000)) }))}</p><div class="mgrid"><button class="danger" data-act="knock:help">${esc(t("mtp_sc_help"))}</button>${fine}</div>`);
  if (a.what === "fine") return "";
  if (!a.gone) return card(`${alertNoteHtml(t, { word: "sos", text: t("mtp_so_wait") })}<div class="mgrid">${fine}</div>`);
  const i = knockIncident(a), told = new Set((i?.steps ?? []).filter((x) => x.what === "told").map((x) => x.text)).size;
  return a.later_fine !== null ? card(noticeHtml(t, { level: "success", text: t("mtp_cr_said") })) : card(`<p>${esc(t(a.what === "help" ? "mtp_so_sent" : "mtp_cr_none", { n: told }))}</p><p>${esc(t("mtp_so_call"))}</p><div class="mgrid">${fine}</div>`);
}
/** The person's own switch; nobody switches it on for somebody else. */
function knockSwitch(): string {
  const on = KNOCK?.on && knockWho === me(), quiet = on && KNOCK.paused_until > Date.now();
  return `<section class="mcard" aria-labelledby="kns"><h2 id="kns">${esc(t("mtp_cr_set"))}</h2><p>${esc(t("mtp_cr_rule"))}</p>${quiet ? `<p><strong>${esc(t("mtp_cr_paused", { time: C.clock(KNOCK.paused_until) }))}</strong></p>` : ""}<div class="mgrid"><button class="secondary" data-act="knock:${on ? "off" : "on"}">${esc(t(on ? "mtp_cr_off" : "mtp_cr_on"))}</button>${on && !quiet ? `<button class="secondary" data-act="knock:pause">${esc(t("mtp_cr_pause"))}</button>` : ""}</div></section>`;
}
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** A worker's phone has a touch screen or a keypad with no touch (catalog/devices.v1.json: the staff phone); the panel chooses. */
const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): one place, the sharing screen; Lock clears it. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: "home", path: PATH } : null),
    state: S, keys: [], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "phone" });
}
function back(): void { if (TRAIL?.canBack()) TRAIL.back(); else draw(); }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  const turned = DM.touch() ? S.turn ?? "upright" : "upright";      // TURN UPDATE 76.8: the phone is tried both ways
  document.querySelector(".phone")?.setAttribute("data-turn", turned);
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: DM.touch() ? "phone.touch" : "phone.keypad", width: 390, height: 844 })));
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-motion")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${knockPart()}${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${knockPart()}${sosPart()}${outPart()}${sayPart()}${safeAsk()}${home()}</div>${DSH.overlay()}`; }
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function act(a: string): void {
  if (a === "knock:fine" || a === "knock:help") {                       // answered over the lock too: seconds count
    if (!KNOCK.answer(Date.now(), a === "knock:fine") && a === "knock:fine") KNOCK.fineAfterAll(Date.now());
    draw(); return;
  }
  if (GATE.act(a)) { if (sayingSafe) { saidSafe(); draw(); } return; }
  const who = me();
  if (a === "agree" && who) { AGREED.add(who); ON_SHIFT.delete(who); }        // agreeing shares nothing by itself: the shift starts it
  else if (a === "stop") { AGREED.delete(who); ON_SHIFT.delete(who); }        // one tap: nothing more is kept from now on
  else if (a === "start" && AGREED.has(who)) ON_SHIFT.add(who);
  else if (a === "end") ON_SHIFT.delete(who);
  else if (a === "syread" || a.startsWith("syans:")) { S.say_read = true; if (a !== "syread") S.said_n = Number(a.slice(6)); S.say_went = S.online; }
  else if (a === "answer:safe" || a === "answer:need_help") { S.safe = a === "answer:safe" ? "safe" : "need_help"; S.went = S.online; }
  else if (a === "sos:ask") { S.sos = "count"; S.sosAt = now(); }
  else if (a === "sos:cancel") S.sos = "";
  else if (a === "sos:now" || a === "sos:quiet") sendSos(a === "sos:quiet");
  else if (a === "sos:safe") { sayingSafe = true; GATE.lockNow(); }
  else if (a === "out:agree") { OUT.agree(outId, who); OUT.leave(outId, "m1"); }
  else if (a === "out:fine" || a === "out:back") sayOut(a === "out:fine" ? "fine" : "back");
  else if (a === "out:longer" && !GATE.limited) { if (OUT.longer(outId, who, 3600, t("mtp_te_longer")).ok) outSaid = now(); }
  else if (a === "knock:on" || a === "knock:off") { if (a === "knock:on") freshKnock(true); else KNOCK.turn(false); }
  else if (a === "knock:pause") KNOCK.pause(Date.now(), 60);
  else if (a === "back") { back(); return; }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(DM.touch() ? ["online", "country", "dark", "lang", "turn"] : ["online", "country", "dark", "lang"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "ask", "off_shift", "sharing", "still", "low_battery", "last_message", "device_off", "only_open", "phone_refused", "message", "message_practice", "message_read", "message_answered", "message_waiting", "safe_ask", "safe_said", "safe_help", "safe_waiting", "team_asked", "team_out", "team_due", "team_late", "team_waiting", "sos_count", "sos_sent", "sos_has_it", "sos_waiting", "crash_asked", "crash_called", "crash_waiting"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); freshSos(); freshOut(k === "team_asked" ? 0 : k === "team_out" || k === "team_waiting" ? 900 : k === "team_due" ? 3700 : k === "team_late" ? 4400 : null); const who = me(); AGREED.delete(who); ON_SHIFT.delete(who); if (k !== "ask") AGREED.add(who); if (k !== "ask" && k !== "off_shift" && !k.startsWith("team_")) ON_SHIFT.add(who); S.moving = k !== "still"; KIT.access.location = k !== "device_off"; SCOPE = k === "only_open" ? "while_using" : k === "phone_refused" ? "none" : "always"; const was = S.battery = 80;
      S.battery = k === "low_battery" ? 15 : k === "last_message" ? 4 : 80; S.said = locBatterySays(was, S.battery) ?? "";
      S.asked = k.startsWith("safe_"); S.say = k === "message_practice" ? "practice" : k === "message_read" ? "read" : k.startsWith("message") ? "asks" : ""; S.said_n = k === "message_answered" || k === "message_waiting" ? 0 : null; S.say_read = S.said_n !== null; S.say_went = k === "message_answered"; S.safe = k === "safe_said" ? "safe" : k === "safe_help" || k === "safe_waiting" ? "need_help" : ""; S.went = k !== "safe_waiting"; const off = k === "message_waiting" || k === "safe_waiting" || k === "team_waiting" || k === "sos_waiting" || k === "crash_waiting"; if (off || !S.online) { S.online = !off; panel(); }
      freshKnock(k.startsWith("crash_")); if (k.startsWith("crash_")) { sampleKnock(k === "crash_called" || k === "crash_waiting" ? 61 : 0); }
      if (k === "team_waiting") sayOut("fine");
      if (k.startsWith("sos_")) { S.sos = "count"; S.sosAt = now(); if (k !== "sos_count") sendSos(false); if (k === "sos_has_it") DESK.hasIt(DESK.incidents[0]!.id, "m1"); }
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); freshSos(); freshKnock(false); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) { if (sayingSafe) { saidSafe(); draw(); } return; } if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { DSH.input(e.target as HTMLInputElement); });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); draw(); if (c.dataset["ctl"] === "turn") (window as unknown as { __refit: () => void }).__refit(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (S.safe && !S.went && S.online && S.ticks % 5 === 0) { S.went = true; draw(); } if (S.say_read && !S.say_went && S.online && S.ticks % 5 === 0) { S.say_went = true; draw(); }
    if (S.sos === "count" && GATE.open) { if (now() - S.sosAt >= GUARDING.sos.countdown_s) sendSos(false); draw(); } else if ((S.sos === "waiting" || quietWaits) && S.online) { goSos(); draw(); } if (outWaits && S.online) { OUT.say(outId, "d1", outWaits.what, "app", outWaits.t); outWaits = null; draw(); }
    if (knockShown && S.ticks % 2 === 0) { const a = KNOCK.asks.at(-1), was = `${a?.what}${a?.gone}`; KNOCK.tick(Date.now()); if (a && (a.what === "asking" || was !== `${a.what}${a.gone}`)) draw(); }
    if (S.ticks % 5 === 0 && outId && OUT.tick() > 0) draw(); if (GATE.tick()) draw(); }, 400);
  const base = Number($("#rig").dataset["width"]) || 400;
  (window as unknown as { __refit: () => void }).__refit = () => { const r = $("#rig"); document.documentElement.style.setProperty("--fit", String(Math.min(1, (r.clientWidth - 8) / (S.turn === "sideways" ? 800 : base)))); };
  addEventListener("resize", () => (window as unknown as { __refit: () => void }).__refit());
  (window as unknown as { __refit: () => void }).__refit();
}
void fitToWidth;
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
