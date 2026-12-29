/** LynkCheck staff phone (build section 7; CHECK UPDATE, master blueprint section 117, emulators check.scanner and check.inspector). Staff
 *  sign in with their own PIN. Scan and check reads the code on a paper, a ticket or a label with the camera, or typed, and says in large
 *  words, with a tone and a vibration, what it is; at a gate it counts who came in. Inspections shows what is due and takes the answers,
 *  the picture and the signature. Both work with no internet. The real parts are ts/src/scanview.ts CkScan and ts/src/inspectview.ts
 *  CkInspect. A name is compared, never shown; an answer is never an accusation. Sample data only. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, panelChange, panelHtml, plain, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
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

import { AccessGate } from "../../../ts/src/permissions.js";
import { ScanCam } from "../../../ts/src/scancam.js";
import { CkScan } from "../../../ts/src/scanview.js";
import { CkInspect } from "../../../ts/src/inspectview.js";

declare const DATA: Build & { brand: { body: string } };
type View = "home" | "scan" | "inspect";
const S: PanelState & { view: View; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "home", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so every scan and inspection is theirs. 8642 is the
 *  sample duress PIN: the phone looks the same but shows nothing to check, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "rita", name: "Rita", role: "staff", pin: "1357", duress: "8642" },
  { person: "jean", name: "Jean", role: "manager", pin: "2580" },
  { person: "u-owner", name: "Marie", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "check-phone", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real parts, with sample codes and sample items
const now = (): number => Math.floor(Date.now() / 1000);
const me = (): string => GATE.me()?.person ?? "rita";
const day = (seconds: number): string => new Date(seconds * 1000).toISOString().slice(0, 10);
const look = { t, icon: (id: string) => icon(id), now, day, online: () => S.online };
/** This phone is shared by staff: the owner or a manager switches the camera on once in the device's settings; until then the code is typed. */
const CAMERA = new AccessGate({ root: () => $("#screen"), t: () => t, device: "shared", where: "android", icon: (id) => icon(id), deviceOn: () => KIT.access });
const CAM = new ScanCam(CAMERA, (text) => { void SCAN.read(text); }, () => draw());
const SCAN = new CkScan({ ...look, lang: () => W.htmlLang(), redraw: () => draw(), camera: () => CAM.view(), signal: (good) => KIT.press(good ? "confirm" : "error") });
let REPORT = false;
/** The people a sample item can be run by; nobody inspects what they run themselves. */
const SEATS = [{ id: "u-owner", name: "Marie", role: "owner" }, { id: "jean", name: "Jean", role: "manager" }, { id: "rita", name: "Rita", role: "reviewer" }, { id: "sam", name: "Sam", role: "reviewer" }, { id: "amina", name: "Amina", role: "staff" }] as const;
const inspections = (): CkInspect => { const x = new CkInspect({ ...look, day: (s) => new Intl.DateTimeFormat(C.locale(), { dateStyle: "medium", timeZone: "UTC" }).format(s * 1000) }, SEATS); x.loadSample(); return x; };
let INS = inspections();
const PATH = "/check";
function seed(): void { SCAN.reset(); SCAN.mode = "check"; SCAN.count = { yes: 0, no: 0 }; INS = inspections(); REPORT = false; }

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => (GATE.limited ? [] : [{ id: "scan", kind: "action", title: t("of_page_ck_scan"), act: "view:scan" }, { id: "inspect", kind: "action", title: t("of_page_ck_inspect"), act: "view:inspect" }]),
  account: () => sampleAccount(t, GATE.role() || "staff", ["staff", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
const top2 = (word: string): string => `${backLink()}<h2>${esc(t(word))}</h2>`;
function home(): string {
  if (GATE.limited) return `<h2>${esc(t("of_page_ck_inspect"))}</h2><p class="hint">${esc(t("ki_empty"))}</p>${appShortFooter(C)}`;      // the quiet duress view shows nothing to check
  const L = INS.live, due = L.list().filter((x) => L.state(x) !== "passed");
  return `<div class="stack"><button class="primary" data-act="view:scan">${icon("ui-qr")}${esc(t("of_page_ck_scan"))}</button><button class="secondary" data-act="view:inspect">${icon("ui-doc")}${esc(t("of_page_ck_inspect"))}</button></div>
    <section class="mcard" aria-labelledby="c_due"><h3 id="c_due">${esc(t("of_page_ck_inspect"))}</h3>${due.length ? `<ul class="points" data-order="fixed" data-why="time_size">${due.map((x) => `<li><div><strong>${esc(/^ki_s_/.test(x.name) ? t(x.name) : x.name)}</strong><span class="sub">${esc(t(L.state(x) === "overdue" ? "ki_overdue" : L.state(x) === "waiting" ? "ki_first" : "mc_st_not_passed"))}</span></div>${x.runs === me() ? "" : `<button class="secondary" data-act="item:${x.id}">${esc(t("ki_open"))}</button>`}</li>`).join("")}</ul>` : `<p class="hint">${esc(t("ki_empty"))}</p>`}</section>${appShortFooter(C)}`;
}
/** An answer that is not good can be told to LynkSafety; the phone never says anyone made a fake. */
function scanPage(): string {
  const bad = SCAN.answer && (SCAN.answer.result === "not_passed" || SCAN.answer.result === "please_check") && SCAN.mode === "check";
  return `${top2("of_page_ck_scan")}<div class="of-phone">${SCAN.html()}${bad ? `<div class="acl-acts"><button type="button" class="secondary" data-act="report">${esc(t("kt_report"))}</button></div>${REPORT ? noticeHtml(t, { level: "info", text: t("kt_report_at") }) : ""}` : ""}</div>`;
}

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "check.scanner", "Check phone", { short_side: 390, touch: true, camera: true, speaker: true, hardware: ["barcode_scanner"] }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** A checker's phone has a touch screen or a keypad with no touch (catalog/devices.v1.json: the staff phone); the panel chooses. */
const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open || S.view !== "scan") CAM.off(); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the start, the scanner and the inspections; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: "home", path: PATH, step: S.view === "home" ? undefined : S.view } : null),
    state: S, keys: ["view"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "phone" });
}
function back(): void { SCAN.reset(); INS.reset(); if (TRAIL?.canBack()) TRAIL.back(); else { S.view = "home"; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  const turned = DM.touch() ? S.turn ?? "upright" : "upright";      // TURN UPDATE 76.8: the phone is tried both ways
  document.querySelector(".phone")?.setAttribute("data-turn", turned);
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: DM.touch() ? "phone.touch" : "phone.keypad", width: 390, height: 844 })));
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-check")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${body()}</div>${DSH.overlay()}`; }
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function body(): string {
  if (GATE.limited) S.view = "home";
  return S.view === "scan" ? scanPage() : S.view === "inspect" ? `${top2("of_page_ck_inspect")}<div class="of-phone">${INS.html(me())}</div>` : home();
}
function go(v: View): void { SCAN.reset(); INS.reset(); REPORT = false; S.view = v; }
function typed(el: HTMLInputElement): void {
  const k = el.dataset["in"] ?? ""; if (k.startsWith("of:kd:scan:")) SCAN.input(k.slice(11), plain(el.value)); else if (k.startsWith("of:kd:ins:")) INS.input(k.slice(10), plain(el.value));
}
function act(a: string): void {
  if (GATE.act(a)) return;
  if (a === "back") { back(); return; }
  if (GATE.limited) { draw(); return; }
  if (a.startsWith("view:")) go(a === "view:scan" ? "scan" : a === "view:inspect" ? "inspect" : "home");
  else if (a.startsWith("item:")) { go("inspect"); INS.act(me(), `open:${a.slice(5)}`); }
  else if (a === "report") REPORT = true;
  else if (a.startsWith("of:kd:scan:")) { REPORT = false; SCAN.act(a.slice(11)); }
  else if (a.startsWith("of:kd:ins:")) INS.act(me(), a.slice(10));
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(DM.touch() ? ["online", "country", "dark", "lang", "turn"] : ["online", "country", "dark", "lang"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "start", "scan", "real_paper", "no_such_code", "report_a_fake", "at_a_gate", "inspections", "one_inspection", "answers_missing", "add_something"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); go("home"); draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); go("home");
      if (["scan", "real_paper", "no_such_code", "report_a_fake", "at_a_gate"].includes(k)) go("scan");
      if (k === "real_paper") SCAN.act("try:real"); if (k === "no_such_code") { SCAN.input("code", "ABCD-2345-WXYZ"); SCAN.act("go"); }
      if (k === "report_a_fake") { SCAN.act("try:cancelled"); REPORT = true; }
      if (k === "at_a_gate") { SCAN.act("mode:gate"); SCAN.act("try:in"); }
      if (["inspections", "one_inspection", "answers_missing", "add_something"].includes(k)) go("inspect");
      const first = INS.live.items.find((x) => x.runs !== me())?.id ?? "";
      if (k === "one_inspection" || k === "answers_missing") INS.act(me(), `open:${first}`); if (k === "answers_missing") INS.act(me(), `save:${first}`);
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  $("#screen").addEventListener("change", (e) => { const el = e.target as HTMLInputElement, f = el.files?.[0], line = /^of:kd:ins:pic:(\w+)$/.exec(el.dataset["file"] ?? "");
    if (line && f) { void f.arrayBuffer().then((b) => { INS.file(line[1]!, new Uint8Array(b)); draw(); }); return; }
    if (el.tagName === "SELECT") { typed(el); draw(); } });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; typed(el); });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); draw(); if (c.dataset["ctl"] === "turn") (window as unknown as { __refit: () => void }).__refit(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (GATE.tick()) draw(); }, 400);
  const base = Number($("#rig").dataset["width"]) || 400;
  (window as unknown as { __refit: () => void }).__refit = () => { const r = $("#rig"); document.documentElement.style.setProperty("--fit", String(Math.min(1, (r.clientWidth - 8) / (S.turn === "sideways" ? 800 : base)))); };
  addEventListener("resize", () => (window as unknown as { __refit: () => void }).__refit());
  (window as unknown as { __refit: () => void }).__refit();
}
void fitToWidth;
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
