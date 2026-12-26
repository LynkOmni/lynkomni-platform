/** LynkCCTV video wall (build section 9; CCTV UPDATE, master blueprint section 89, emulator cctv.wall), on any TV with a browser. It
 *  shows its cameras; when something needs somebody, that camera comes first and large for a minute with only the level and the place,
 *  because a wall is read by everybody in the room. When everybody must leave, it shows the ways out. A silent alarm never shows here,
 *  and a camera without a picture says so. The buttons beside it play what happens. The real engines are ts/src/camwatchlive.ts
 *  LiveCameraWatch and camalarmlive.ts LiveCameraAlarms; the pictures are drawings (ts/src/camview.ts). Sample data only. */
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, stateButtons } from "../../../ts/src/emulator.js";
import { turnDevice } from "../../../ts/src/turn.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import type { UserState } from "../../../ts/src/pos.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { alertTagHtml, alertWallHtml } from "../../../ts/src/alertcard.js";
import { alertPublic } from "../../../ts/src/alerts.js";
import { LiveCameras } from "../../../ts/src/camlive.js";
import { LiveCameraAlarms } from "../../../ts/src/camalarmlive.js";
import { LiveCameraWatch } from "../../../ts/src/camwatchlive.js";
import { cnWord } from "../../../ts/src/camanswer.js";
import { camPictureHtml, type CvLook, type CvPicture, type CvScene } from "../../../ts/src/camview.js";

declare const DATA: Build;
const S: PanelState & { ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: true, lang: "en", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <E extends HTMLElement>(sel: string): E => document.querySelector(sel) as E;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });


// ---- the real engines, with a sample shop of six cameras
const now = (): number => Math.floor(Date.now() / 1000), L: CvLook = { t, esc, icon: (id) => icon(id), clock: (s) => C.clock(s * 1000) };
const PLACES: readonly [string, CvScene][] = [["cv_s_door", "hall"], ["cv_s_floor", "shop"], ["cv_s_till", "till"], ["cv_s_yard", "yard"], ["cv_s_parking", "parking"], ["cv_s_gate", "gate"]];
let CAMS = new LiveCameras([{ id: "o1", role: "owner" }], "sample", now, "Max"), A = new LiveCameraAlarms(CAMS), Q = new LiveCameraWatch(A, "sample"), SITE = "", WALL = "", SEEN = "";
function seed(): void {
  CAMS = new LiveCameras([{ id: "o1", role: "owner" }], "sample", now, "Max"); A = new LiveCameraAlarms(CAMS); Q = new LiveCameraWatch(A, "sample"); SEEN = "";
  SITE = CAMS.addSite({ name: "Corner Shop" }, "o1").id!; for (const [name] of PLACES) CAMS.addCamera({ site: SITE, name, place: "public", kbps: 2000 }, "o1"); CAMS.setMode(SITE, "closed", "o1");
  const yard = cam("cv_s_yard"); CAMS.mask(yard, [[7800, 1200], [9900, 1200], [9900, 5200], [7800, 5200]], "o1"); A.addZone({ camera: yard, kind: "intrusion", points: [[500, 4000], [9500, 4000], [9500, 9900], [500, 9900]] }, "o1");
  WALL = Q.addWall(SITE, "1", CAMS.cameras.map((c) => c.id), "o1").id!;
}
const cam = (name: string): string => CAMS.cameras.find((c) => c.name === name)!.id;
/** What the wall shows is worked out again every few seconds; it is drawn again only when it changed. */
const shown = (): string => JSON.stringify([Q.shows(WALL), !!A.evacuating[SITE], CAMS.cameras.map((c) => c.at.state), Math.floor(now() / 60)]);
const picture = (id: string): CvPicture => { const c = CAMS.camera(id)!; return { id, name: t(c.name), scene: PLACES.find(([n]) => n === c.name)![1], state: c.at.state, since: c.at.t, at: now(), live: true, masks: c.masks, seen: id === SEEN ? [{ kind: "person", at: [5200, 8900] }] : [] }; };
function wallHtml(): string {
  if (A.evacuating[SITE]) return alertWallHtml({ text: t("cv_out"), how: t("cv_w_leave"), ways: ["cv_s_door", "cv_s_gate"].map((k) => ({ icon: icon("ui-signout", "ic al-way"), text: t("cv_w_exit", { name: t(k) }) })) });
  const ids = Q.shows(WALL), w = Q.walls.find((x) => x.id === WALL)!, al = w.alarm && A.alarms.find((a) => a.id === w.alarm!.id), say = al ? alertPublic(cnWord(al), t(CAMS.camera(al.camera!)!.name)) : null;
  return `<div class="wgrid${say ? " wfirst" : ""}">${ids.map((id, i) => `<div class="wtile"${say && !i ? ' role="status"' : ""}>${say && !i ? `<p class="wsay">${alertTagHtml(t, say.word)} <strong>${esc(say.place)}</strong></p>` : ""}${camPictureHtml(L, picture(id))}</div>`).join("")}</div>`;
}
const DM = new DeviceMode(DEVICES, "queue-display");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => undefined, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "cctv.wall", "Video wall", { short_side: 1080, keys: true }, "tv"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
const KW = wireKit(KIT, { t, icon: (id, cls) => icon(id, cls), online: () => S.online, redraw: () => draw() });
let REFIT: (() => void) | undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tv"), screens: [$("#screen")], turn: S.turn, width: 724, sidewaysWidth: 460, shape: { width: 1920, height: 1080, device: "queue-display" } }, REFIT);
function draw(): void { drawScreen(); turnNow(); KW.after($("#screen")); }
function drawScreen(): void {
  SHOWN = shown(); const el = $("#screen"); DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.dataset["alone"] = ""; el.innerHTML = wallHtml();
  const tl = $("#till"), out = !!A.evacuating[SITE], cut = CAMS.camera(cam("cv_s_parking"))!.at.state !== "ok"; applyRoot(tl, W);
  const b = (a: string, k: string, off = false): string => `<button type="button" data-act="${a}"${off ? " disabled" : ""}>${esc(t(k))}</button>`;
  tl.innerHTML = `<h3>${esc(t("ga_p_play"))}</h3><div class="tbtns">${b("person", "cv_w_person", out)}${b(cut ? "back" : "cut", cut ? "cv_w_back" : "cv_w_cut", out)}${b(out ? "clear" : "out", out ? "cv_out_end" : "cv_out")}</div>`;
}
let SHOWN = "";
function act(a: string): void {
  if (a === "person") { SEEN = cam("cv_s_yard"); A.sight({ id: `v${A.alarms.length}${now()}`, camera: SEEN, t: now(), track: `${now()}`, kind: "person", at: [5200, 8900], sure: 90 }); }
  else if (a === "cut") A.camera(cam("cv_s_parking"), "offline"); else if (a === "back") CAMS.health(cam("cv_s_parking"), "ok");
  else if (a === "out") A.evacuate(SITE, "o1"); else if (a === "clear") A.allClear(SITE, "o1");
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["all_cameras", "please_check", "no_picture", "silent_alarm", "everybody_out"], (k) => {
    seed(); if (k === "please_check") act("person"); if (k === "no_picture") act("cut"); if (k === "silent_alarm") A.duress(SITE, "o1"); if (k === "everybody_out") act("out"); draw();
  });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  $("#panel").addEventListener("change", (e) => { const el = e.target as HTMLInputElement & HTMLSelectElement; if (DEV.change(el)) return; if (panelChange(el, S, DATA)) panel(); draw(); });
  document.addEventListener("keydown", (e) => { DEV.key(e); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (shown() !== SHOWN) draw(); }, 400);
  REFIT = fitRig($("#rig"), 724); turnNow();
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
