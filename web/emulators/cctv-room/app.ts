/** LynkCCTV control room (build section 9; CCTV UPDATE, master blueprint section 89, emulator cctv.control_room; LIVE ALERTS). Every site
 *  of the business on one screen: what needs somebody now, who is called and who is on the way; the cameras, live and earlier; moving a
 *  camera; finding a moment by what was seen; keeping it as evidence that shows if it was changed; and how the site is doing. The real
 *  engines are ts/src/camlive.ts LiveCameras, camalarmlive.ts LiveCameraAlarms, camwatchlive.ts LiveCameraWatch and camanswer.ts
 *  LiveCameraAnswers; every picture is drawn by ts/src/camview.ts. The pictures are drawings, never photos of anybody. Sample data only. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { AlertBell, alertRing } from "../../../ts/src/alertcard.js";
import { wireNotices } from "../../../ts/src/errorbox.js";
import { feelFor } from "../../../ts/src/notify.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, plain, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { designedState, panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { AccessGate } from "../../../ts/src/permissions.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { camDesk, CAM_DESK_VIEWS, CAM_DESK_WORD } from "../../../ts/src/camdesk.js";
import { CAM_CASE_STATES } from "../../../ts/src/camcasedesk.js";
import { insSample } from "../../../ts/src/installers.js";
import { snHost } from "../../../ts/src/sitesign.js";
import { formatMoney } from "../../../ts/src/pos.js";
import { FleetMap } from "../../../ts/src/fleetmap.js";
import { cmpShow } from "../../../ts/src/cammap.js";
import { camFiguresSample, camSample } from "../../../ts/src/camsample.js";
import { stickNow } from "../../../ts/src/camstick.js";
import { cnWord } from "../../../ts/src/camanswer.js";

declare const DATA: Build & { brand: { body: string } };
const S: PanelState & { view: string; camera: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "now", camera: "", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so every look and every answer is theirs. 8642 is the
 *  sample duress PIN: the screen looks the same but shows no cameras, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "m1", name: "Eric", role: "manager", pin: "2580", duress: "8642" },
  { person: "g1", name: "Paul", role: "guard", pin: "1357" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "cctv-room", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engines, with a sample shop and a sample warehouse
const NAME: Record<string, string> = { g1: "Paul", m1: "Eric", o1: "Grace", c1: "Ama" };
const H = 3600;
const now = (): number => Math.floor(Date.now() / 1000);
const me = (): string => GATE.me()?.person ?? "";
let W0 = camSample(t("cv_plate_hint"), t("cv_v_wear_eg"), { why: t("cv_v_why_eg"), contact: t("cv_v_contact_eg") }), { cams: CAMS, alarms: A, watch: Q, answers: N, cam: CAM } = W0;
const PATH = "/cctv/control", num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n), clock = (s: number): string => C.clock(s * 1000);
/** Everything a person sees and does here is the shared desk (ts/src/camdesk.ts); this page is its device. */
/** This device's microphone, only to speak live through a camera (ts/src/permissions.ts); nothing is recorded. */
const MIC = new AccessGate({ root: () => document.querySelector<HTMLElement>("#screen"), t: () => t, device: "shared", where: "android", screen: () => null, icon: (id) => icon(id), deviceOn: () => KIT.access, state: async () => "ask" });
const FITTERS = insSample(new Date().toISOString().slice(0, 10));
const D = camDesk({ zone: () => C.pack().tz, locale: () => C.locale(), fitters: { all: () => FITTERS, look: { t: (k, v) => t(k, v), esc, icon: (id) => icon(id), km: (n) => new Intl.NumberFormat(C.locale(), { style: "unit", unit: "kilometer" }).format(n), day: (iso) => C.date(Date.parse(iso)) } }, map: true, stick: () => STICK || (!!stickNow() && !KIT.hw.down("joystick")), signs: snHost({ t: (k, v) => t(k, v), esc, icon: (id) => icon(id), num, lang: () => S.lang, packs: DATA.i18n, zone: () => ({ country: C.pack().sample ? "" : C.pack().code, currency: C.pack().currency }), local: () => [C.pack().locale.split("-")[0] ?? "", C.pack().ui], money: (m, c, l) => formatMoney(m, c, l) }), lang: () => S.lang, t, esc, icon: (id) => icon(id), clock, date: (ms) => C.date(ms), num, now, me, role: () => GATE.role() || "", names: NAME, staff: () => STAFF.staff.map((p) => ({ id: p.person, name: p.name })), S, redraw: () => draw(), microphone: async () => (await MIC.need("microphone")) === "use" }, W0), F = D.F;
/** The business's own sites on LynkMap; its marks are put together again after every move. */
const MAP: FleetMap = new FleetMap({ t: (k, v) => t(k, v), all: () => t("cv_mp_all"), dark: () => S.dark, locale: () => C.locale(), home: () => ({ country: C.pack().sample ? "" : C.pack().code, zone: C.pack().tz }), moved: () => onMap() });
function onMap(): void { const slot = document.querySelector<HTMLElement>("#screen [data-cammap]"), h = { t: (k: string, v?: Record<string, string | number>) => t(k, v), name: D.camName, num, me }, open = N.open(null); if (!slot) return; const spots = cmpShow(CAMS, open, h, MAP); if (spots && MAP.ready(slot, spots.key, spots.fit)) MAP.show(slot, cmpShow(CAMS, open, h, MAP)!); }
function seed(): void { W0 = camSample(t("cv_plate_hint"), t("cv_v_wear_eg"), { why: t("cv_v_why_eg"), contact: t("cv_v_contact_eg") }); ({ cams: CAMS, alarms: A, watch: Q, answers: N, cam: CAM } = W0); camFiguresSample(W0); D.load(W0); D.drawSample(CAM); }
const BELL = new AlertBell();
function alarmRing(): void { if (!GATE.open || GATE.limited) return; const s = BELL.due(N.open(null).map((a) => ({ id: a.id, word: cnWord(a), st: N.state(a.id)! }))); if (s) alertRing(feelFor(s, { quiet: false, silent: false, lowData: false }).tones, EMULATOR_REGISTER.sounds.volume_gain[KIT.now().volume] ?? 0.06); }
// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [...CAM_DESK_VIEWS.map((v): Entry => ({ id: v, kind: "action", title: t(CAM_DESK_WORD[v]), act: `view:${v}` })), ...(GATE.limited ? [] : CAMS.cameras.map((c): Entry => ({ id: c.id, kind: "action", title: `${D.camName(c.id)} · ${D.siteName(c.site)}`, act: `camera:${c.id}` })))],
  account: () => sampleAccount(t, GATE.role() || "guard", ["guard", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const tabsHtml = (): string => `<div class="tabs" role="tablist" data-order="fixed" data-why="most_used">${CAM_DESK_VIEWS.map((v) => `<button type="button" role="tab" aria-selected="${S.view === v}" data-act="view:${v}">${esc(t(CAM_DESK_WORD[v]))}</button>`).join("")}</div>`;
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "cctv.control_room", "Camera control room", { short_side: 768, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** The control room is a computer or a tablet on a stand, with a touch screen or with keys and no touch (catalog/devices.v1.json: the tablet); the panel chooses. */
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
let SHOWN = "";
function draw(): void {
  const el = document.activeElement as HTMLElement | null, was = el && $("#screen")?.contains(el) ? el.dataset["act"] : undefined;   // a drawing again never takes the keyboard's place away
  const typed = el instanceof HTMLInputElement && el.id && el.type !== "range" && $("#screen").contains(el) ? { id: el.id, at: el.selectionStart ?? el.value.length } : null;
  SHOWN = D.live(); drawScreen(); if (typed) { const b = document.getElementById(typed.id) as HTMLInputElement | null; b?.focus({ preventScroll: true }); try { b?.setSelectionRange(typed.at, typed.at); } catch { /* a box without a cursor */ } }
  if (was) [...$("#screen").querySelectorAll<HTMLElement>("[data-act]")].find((x) => x.dataset["act"] === was)?.focus({ preventScroll: true });
  KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): each tab and one camera; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH, step: S.view === "now" ? undefined : S.view } : null),
    state: S, keys: ["view", "camera"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function back(): void { if (TRAIL?.canBack()) { D.clear(); TRAIL.back(); } else { D.clear(); S.view = "now"; S.camera = ""; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-cctv")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${body()}</div>${DSH.overlay()}`; onMap(); }
  $("#mark").innerHTML = DATA.brand.body;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function body(): string {
  if (GATE.limited) return `${tabsHtml()}<p class="sub">${esc(t("ga_none"))}</p>`;            // the quiet view under duress: no cameras and no alerts
  if (S.view === "camera" && !CAMS.camera(S.camera)) S.view = "now";
  return `${S.view === "camera" ? "" : tabsHtml()}${D.view(S.view)}`;
}
function act(a: string): void {
  const [k = "", v = ""] = a.split(":");
  if (GATE.act(a)) { if (!GATE.open) { D.forget(); S.view = "now"; S.camera = ""; } return; }
  if (k === "back") { back(); return; }
  if (GATE.limited) { if (k === "view" && (CAM_DESK_VIEWS as readonly string[]).includes(v)) S.view = v; draw(); return; }
  D.act(a); draw();
}
/** The sample recorders speak by themselves, as real ones do. */
function alive(): boolean { if (S.ticks % 25 === 0) W0.power.still(); if (S.ticks % 25 === 0) for (const r of CAMS.recorders) if (r.id !== QUIET) CAMS.beat(r.id); W0.own.tick(); W0.own.warn(); alarmRing(); return D.live() !== SHOWN; }
/** The review panel plugs a sample joystick in; a real one is read as it is. */
let STICK = false;
function joystick(): void { const x = GATE.open && !GATE.limited && !KIT.hw.down("joystick") ? stickNow() : null; if (x && D.stick(x, Date.now())) draw(); }
let QUIET = "";
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", ...CAM_DESK_VIEWS, "calm", "going", "what_was_it", "done_note", "pass_on", "panic", "silent", "one_camera", "arrange", "zoomed", "full_screen", "playing", "same_moment", "one_part", "saved_picture", "wrong_time", "settings", "area_hours", "draw_area", "cover_part", "take_down", "old_alarms", "resting", "counted_none", "counted_week", "day_minute", "stood", "till_sales", "views", "drawing", "drawing_none", "drawing_room", "drawing_tap", "plan_new", "share_live", "share_running", "share_alarm", "joystick", "no_picture", "covered", "moving", "in_use", "earlier", "gap", "keep_reason", "kept", "found", "in_words", "no_word", "nothing", "next", "alike", "plate_empty", "packed", "share_name", "shared", "answer_empty", "answered", "quiet_recorder", "out_ask", "out", "guard_view", ...CAM_CASE_STATES, "blurred", "clear_ask", "clear_empty", "clear_now", "clear_read", "blur_off", "sign_sheet", "sign_plates", "sign_stickers", "sign_write", "sign_empty"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); D.clear(); draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    if (k === "guard_view") { GATE.lockNow(); GATE.goAfterPin(() => { seed(); S.view = "cameras"; draw(); }); draw(); return; }   // sign in as Paul to see what a guard sees
    GATE.goAfterPin(() => { seed(); QUIET = ""; S.view = "now"; S.camera = ""; const al = A.alarms.find((q) => q.kind === "intrusion")!.id, base = now(), yard = CAM["yard"]!;
      if ((CAM_DESK_VIEWS as readonly string[]).includes(k)) act(`view:${k}`);
      if (k === "calm") for (const q of A.alarms) { N.step(q.id, "going", me()); N.step(q.id, "done", me(), { text: "ok", outcome: "test" }); }
      if (["going", "what_was_it", "done_note", "pass_on"].includes(k)) act(`al:going:${al}`); if (k === "what_was_it" || k === "done_note") act(`al:done:${al}`); if (k === "done_note") { act("was:false"); act(`al:save:${al}`); } if (k === "pass_on") act(`al:pass:${al}`);
      if (k === "panic") A.panic(F.site, "c1", CAM["till"]!); if (k === "silent") A.duress(F.site, "c1");
      if (["one_camera", "moving", "in_use", "earlier", "gap", "keep_reason", "kept"].includes(k)) act(`camera:${yard}`); if (k === "no_picture") act(`camera:${CAM["cars"]!}`); if (k === "covered") { A.camera(CAM["door"]!, "covered"); act(`camera:${CAM["door"]!}`); }
      if (["settings", "area_hours", "draw_area", "cover_part", "take_down"].includes(k)) { act(`camera:${yard}`); act("st:open"); if (k === "area_hours") act(`st:edit:${A.zones[0]!.id}`); if (k === "draw_area") { act("st:draw"); act("st:tap:9"); } if (k === "cover_part") act("st:ask:cover:0"); if (k === "take_down") act("st:ask:down"); }
      if (k === "counted_none") { A.zones = A.zones.filter((z) => z.kind !== "line"); act("view:figures"); } if (k === "counted_week") { act("view:figures"); act("fg:week"); }
      if (k === "day_minute") { act(`camera:${CAM["floor"]!}`); act("fg:film"); } if (k === "stood") { act(`camera:${CAM["floor"]!}`); act("fg:heat"); } if (k === "till_sales") act(`camera:${CAM["till"]!}`);
      if (k === "views") { act(`camera:${yard}`); for (const n of ["cv_s_gate", "cv_s_yard"]) { D.figuresKeep(yard, t(n)); act("move:left"); } }
      if (k.startsWith("drawing") || k === "plan_new") { act("view:cameras"); if (k === "drawing_none") D.drawNone(); act("bd:open"); if (k === "drawing_room" || k === "drawing_tap") act("bd:mode:change"); if (k === "drawing_tap") { D.input("bd_room", t("cv_s_hall")); act("bd:room"); } if (k === "plan_new") { act("bd:mode:plan"); act("bd:new"); act("bd:tap:38"); D.input("bd_kind", "round"); act("bd:new"); act("bd:tap:23"); } }
      if (k.startsWith("share_")) { act(`camera:${yard}`); act(k === "share_alarm" ? `ln:alarm:${al}` : "ln:live"); if (k === "share_running") { D.input("ln_who", "Kofi Mensah"); D.input("ln_why", t("cv_j_title_hint")); act("ln:make"); D.openLink(); } }
      STICK = k === "joystick"; if (STICK) { act(`camera:${yard}`); act("move:left"); }
      if (k === "old_alarms") { N.step(al, "going", me()); N.step(al, "done", me(), { text: t("cv_j_title_hint"), outcome: "false" }); act("st:old"); } if (k === "resting") act("st:rest");
      if (k === "arrange") { act("view:cameras"); act("pl:arrange"); act("pl:turn"); }
      if (["zoomed", "full_screen", "playing", "same_moment", "one_part", "saved_picture", "wrong_time"].includes(k)) { act(`camera:${yard}`); if (k === "zoomed" || k === "full_screen") act("pl:in"); if (k === "full_screen") act("pl:full"); if (k === "playing") { F.at = base - 3 * H; act("pl:play"); } if (k === "same_moment") { F.at = base - 3 * H; act("pl:strip"); act("pl:beside"); } if (k === "one_part") { act("pl:parts"); act("pl:part:9"); act("pl:part:8"); act("pl:search"); } if (k === "saved_picture") { act("pl:still"); act("view:proof"); } if (k === "wrong_time") { F.pl_time = "99"; act("pl:time"); } }
      if (k === "moving") act("move:left"); if (k === "in_use") Q.moving[yard] = { who: me() === "o1" ? "m1" : "o1", rank: "alarm", t: base }; if (k === "earlier") F.at = base - 7 * H + 190; if (k === "gap") F.at = base - 4 * H - 1800;
      if (k === "keep_reason" || k === "kept") { act("ask:keep"); if (k === "kept") F.reason = t("cv_keep_hint"); act("keep"); }
      if (k === "in_words" || k === "no_word") { act("view:find"); F.ask_words = k === "no_word" ? "…" : `${t("ga_c_car")}, ${t("cv_c_red")}`; act("ask_words"); }
      if (["found", "nothing", "next", "alike"].includes(k)) { act("view:find"); F.colour = k === "nothing" ? "yellow" : "red"; act("find"); if (k === "next") act("next:s1"); if (k === "alike") act("alike:s1"); }
      if (k === "plate_empty") { act("view:find"); act("plate"); }
      if (["packed", "share_name", "shared"].includes(k)) { CAMS.lock({ cameras: [yard], start: base - 5 * H - 600, end: base - 4 * H - 1800, days: 90, reason: t("cv_keep_hint") }, "o1"); act("view:proof"); act(`pack:${CAMS.locks[0]!.id}`); const p = CAMS.packs[0]; if (p && k !== "packed") { act(`ask:${p.id}`); if (k === "shared") F.viewer = "Kofi Mensah"; act(`share:${p.id}`); } }
      if (["answer_empty", "answered", "out_ask", "out", "quiet_recorder"].includes(k)) act("view:site"); if (k === "answer_empty" || k === "answered") { act(`ask:${CAMS.requests[0]!.id}`); if (k === "answered") { F.words = t("cv_v_yes_eg"); F.only = t("cv_v_only_eg"); } act("answer:yes"); }
      if (k.startsWith("sign_")) { act("view:site"); D.signShow(k); }
      if (k === "quiet_recorder") { QUIET = CAMS.recorders[0]!.id; CAMS.recorders[0]!.beat = base - 120; } if (k === "out_ask" || k === "out") act("ask:out"); if (k === "out") act("out");
      if (["blurred", "clear_ask", "clear_empty", "clear_now", "clear_read", "blur_off"].includes(k)) { CAMS.setBlur(yard, true, "", "o1"); if (k === "clear_read") { CAMS.clearly(yard, t("cv_j_title_hint"), me() === "o1" ? "m1" : "o1"); act("view:site"); } else if (k === "blur_off") { act("view:site"); act(`ask:blur:${yard}`); act(`blur:${yard}`); } else { act(`camera:${yard}`); if (k !== "blurred") act("ask:clearly"); if (k === "clear_now") F.clear_why = t("cv_j_title_hint"); if (k === "clear_empty" || k === "clear_now") act("clearly"); } }
      if ((CAM_CASE_STATES as readonly string[]).includes(k)) { act(k.startsWith("own") ? "view:site" : "view:cases"); D.stage(k, F.site); }
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const f = el.dataset["field"] ?? "", v = plain(el.value).slice(0, 300);
    if (D.input(f, v)) { draw(); if (f === "at") document.getElementById("cAt")?.focus(); } });
  document.addEventListener("change", (e) => { const el = e.target as HTMLSelectElement, p = el.dataset?.["pick"], of = el.dataset?.["file"], f0 = (e.target as HTMLInputElement).files?.[0]; if (of && f0) D.file(of, f0); if (p && D.input(p, el.value)) draw(); });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); const l = alive(); if (GATE.tick() || (l && GATE.open && !(document.activeElement instanceof HTMLInputElement && $("#screen").contains(document.activeElement)))) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
