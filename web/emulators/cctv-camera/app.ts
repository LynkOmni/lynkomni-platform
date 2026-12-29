/** An old phone or tablet as a camera (build section 9; CCTV UPDATE, master blueprint section 89, emulator cctv.camera). It films only
 *  after LynkOmni's own question and the phone's, says so to everybody in front of it, sends still pictures only on slow internet, and
 *  rests when it is too hot. Stopping it, or changing anything, needs a PIN. The real engine is ts/src/camphone.ts LivePhoneCamera;
 *  the picture is a drawing, and this emulator never uses the camera of your device. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, EventLog, Words, applyRoot, esc, panelChange, panelHtml, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { designedState, panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { AccessGate } from "../../../ts/src/permissions.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { LivePhoneCamera } from "../../../ts/src/camphone.js";
import { camPictureHtml, type CvLook } from "../../../ts/src/camview.js";
import { camSample } from "../../../ts/src/camsample.js";

declare const DATA: Build & { brand: { body: string } };
const S: PanelState & { view: string; camera: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "camera", camera: "", ticks: 0 };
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
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "cctv-camera", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engine: this old phone is the camera at the front door of the sample shop
const now = (): number => Math.floor(Date.now() / 1000), me = (): string => GATE.me()?.person ?? "";
let W0 = camSample(""), P = new LivePhoneCamera(W0.cams, W0.cam["door"]!, now);
const PATH = "/cctv/camera", clock = (n: number): string => C.clock(n * 1000), num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n);
const L: CvLook = { t, esc, icon: (id) => icon(id), clock };
/** battery: hours left when it is not plugged in, 0 when it is; moved: when something last moved in front of it. */
const F = { msg: "", how: "", battery: 0, moved: 0, dim: false };
function clear(): void { F.msg = ""; F.how = ""; }
function seed(): void { W0 = camSample(""); P = new LivePhoneCamera(W0.cams, W0.cam["door"]!, now); clear(); F.battery = 0; F.moved = 0; F.dim = false; }
/** LynkOmni's own question comes first, then the phone's (ts/src/permissions.ts). In this emulator the phone always says yes and nothing is filmed. */
const EYE = new AccessGate({ root: () => document.querySelector<HTMLElement>("#screen"), t: () => t, device: "own", where: "android", icon: (id) => icon(id), state: async () => (S.view === "asked" ? "ask" : "allowed"), ask: async () => true });
const live = (): string => JSON.stringify([P.films(), P.hot, P.sends(S.online), F.battery, F.moved, F.dim]);
const btn = (a: string, word: string, main = false): string => `<button class="${main ? "primary" : "secondary"}" data-act="${a}">${esc(t(word))}</button>`;
const tick = (id: string, on: boolean, word: string): string => `<label class="tick" for="${id}"><input type="checkbox" id="${id}" data-tick="${id}"${on ? " checked" : ""}><span>${esc(t(word))}</span></label>`;
/** What everybody in front of the phone reads while it films. */
const signHtml = (): string => `<section class="card sign" role="status"><h2>${icon("product-cctv")}<span>${esc(t("cv_o_sign"))}</span></h2><p>${esc(t("cv_o_ask"))}</p></section>`;
function cameraView(): string {
  const on = P.since !== null, s = P.sends(S.online), cam = W0.cams.camera(P.camera)!;
  return `${on && P.films() ? signHtml() : ""}<h2>${esc(t("cv_o_title"))}</h2>${F.msg ? noticeHtml(t, { level: "error", text: F.msg, how: F.how }) : ""}
    ${P.hot ? noticeHtml(t, { level: "warning", text: t("cv_o_hot"), how: t("cv_o_hot_how") }) : ""}
    ${on ? `<figure class="cv-big">${camPictureHtml(L, { id: cam.id, name: t(cam.name), scene: "hall", state: P.hot ? "offline" : "ok", since: now(), at: now(), live: true, masks: [], seen: F.moved ? [{ kind: "person", at: [5200, 8900] }] : [] })}</figure><p><strong>${esc(t("cv_o_on", { time: clock(P.since!) }))}</strong></p>${F.moved ? `<p role="status">${esc(t("cv_o_moved", { time: clock(F.moved) }))}</p>` : ""}${s === "stills" ? noticeHtml(t, { level: "info", text: t("cv_o_weak") }) : s === "nothing" && !P.hot ? noticeHtml(t, { level: "info", text: t("cv_o_nonet") }) : ""}` : `<p>${esc(t("cv_o_point"))}</p>`}
    ${F.battery ? noticeHtml(t, { level: "warning", text: t("cv_o_battery", { n: num(F.battery) }), how: t("cv_o_plug") }) : ""}
    <section class="card" aria-labelledby="o_s"><h3 id="o_s">${esc(t("cv_o_set"))}</h3>${tick("oNight", P.night, "cv_o_night")}${tick("oTell", P.tell, "cv_o_tell")}</section>
    <div class="acts">${on ? btn("stop", "cv_o_stop") : btn("start", "cv_o_start", true)}${on ? btn("dim", "cv_o_dark") : ""}</div>`;
}
// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [{ id: "camera", kind: "action", title: t("cv_o_title"), act: "view:camera" }],
  account: () => sampleAccount(t, GATE.role() || "manager", ["manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "cctv.camera", "Old phone as a camera", { short_side: 390, touch: true, camera: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** The phone has a touch screen, or keys and no touch (catalog/devices.v1.json: the staff phone); the panel chooses. */
const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
const refit = (): void => { const g = $("#rig"); document.documentElement.style.setProperty("--fit", String(Math.min(1, (g.clientWidth - 8) / (S.turn === "sideways" ? 800 : 400)))); };
let SHOWN = "";
function draw(): void { SHOWN = live(); drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): each tab and one camera; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH, step: S.view === "camera" ? undefined : S.view } : null),
    state: S, keys: ["view", "camera"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "phone" });
}
function back(): void { if (TRAIL?.canBack()) { clear(); TRAIL.back(); } else { clear(); S.view = "camera"; S.camera = ""; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  const turned = DM.touch() ? S.turn ?? "upright" : "upright";      // TURN UPDATE 76.8: the phone is tried both ways
  document.querySelector(".phone")?.setAttribute("data-turn", turned);
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: DM.touch() ? "phone.touch" : "phone.keypad", width: 390, height: 844 })));
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-cctv")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = F.dim && P.films() ? `<button type="button" class="dimmed" data-act="wake"><strong>${icon("product-cctv")} ${esc(t("cv_o_sign"))}</strong><span>${esc(t("cv_o_wake"))}</span></button>` : `${top("")}<div class="rbody">${P.films() ? signHtml() : ""}${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${body()}</div>${DSH.overlay()}`; }
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
/** Under a duress PIN the phone looks as if it does nothing special, and keeps filming. */
const body = (): string => (GATE.limited ? `<h2>${esc(t("cv_o_title"))}</h2><p class="sub">${esc(t("ga_none"))}</p>` : cameraView());
async function start(): Promise<void> { const r = P.start(me(), (await EYE.need("camera")) === "use"); S.view = "camera"; if (!r.ok) { F.msg = t(r.why === "hot" ? "cv_o_hot" : "cv_o_need"); F.how = t(r.why === "hot" ? "cv_o_hot_how" : "fd_ask_manager"); } draw(); }
function act(a: string): void {
  if (a === "wake") { F.dim = false; draw(); return; }
  if (GATE.act(a)) { if (!GATE.open) clear(); return; }
  const [k = ""] = a.split(":"); if (k === "back") { back(); return; } if (GATE.limited) { draw(); return; } clear();
  if (k === "start") { void start(); return; }
  if (k === "stop") P.stop(me()); else if (k === "dim") { F.dim = true; GATE.lockNow(); }
  draw();
}
const alive = (): boolean => live() !== SHOWN;
function panel(): void {
  $("#panel").innerHTML = panelHtml(DM.touch() ? ["online", "country", "dark", "lang", "turn"] : ["online", "country", "dark", "lang"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "ready", "phone_asks", "filming", "filming_locked", "dark_screen", "something_moves", "slow_internet", "no_internet", "too_hot", "on_battery"], (k) => {
    if (k === "lock_screen" || k === "duress") { seed(); GATE.lockNow(); draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    F.dim = false; GATE.goAfterPin(() => { seed(); S.online = k !== "no_internet"; S.view = k === "phone_asks" ? "asked" : "camera"; if (k === "ready") { draw(); return; } if (k === "phone_asks") { draw(); void start(); return; }
      P.start(me(), true); if (k === "something_moves") F.moved = now() - 60; if (k === "slow_internet") P.kbps = 200; if (k === "too_hot") P.heat(460); if (k === "on_battery") F.battery = 4;
      if (k === "filming_locked") GATE.lockNow(); if (k === "dark_screen") act("dim"); panel(); draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { DSH.input(e.target as HTMLInputElement); });
  document.addEventListener("change", (e) => { const el = e.target as HTMLInputElement, k = el.dataset?.["tick"]; if (k === "oNight") P.night = el.checked; else if (k === "oTell") P.tell = el.checked; });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); draw(); if (c.dataset["ctl"] === "turn") refit(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); const l = alive(); if (GATE.tick() || (l && GATE.open && !(document.activeElement instanceof HTMLInputElement && $("#screen").contains(document.activeElement)))) draw(); }, 400);
  addEventListener("resize", refit); refit();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
