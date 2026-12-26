/** LynkBooking check-in kiosk (build section 8; BOOKING UPDATE, master blueprint 64, emulator booking.check_in_kiosk). A guest scans a
 *  ticket or types its code and is checked in, with their room or what is still to pay. The kiosk shows no name and no list, ends each
 *  visit by itself after a short time and keeps nothing for the next person; wrong codes in a row make it wait. It works with no
 *  internet. The rules are ts/src/booklive.ts. Sample data only. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { sha256, shaHex, shaUtf8 } from "../../../ts/src/sha256.js";
import { BookHouse } from "../../../ts/src/bookhouse.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, plain, randomBelow, stateButtons } from "../../../ts/src/emulator.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { brandMark } from "../../../ts/src/brand.js";
import type { BhLook } from "../../../ts/src/bookhouse.js";
import { VisitEnd } from "../../../ts/src/visitend.js";
import type { VeLook } from "../../../ts/src/visitend.js";
import { bkAt, bkDate } from "../../../ts/src/booklive.js";

declare const DATA: Build;
type View = "home" | "scan" | "result";
const S: PanelState & { view: View; typed: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "home", typed: "", ticks: 0 };
let SAID: BhLook | null = null, WOKE = 0;
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const PEOPLE = [{ id: "o1", role: "owner" }, { id: "kiosk", role: "desk" }];

// ---- the real engine, with one sample house. The sample day opens at 13:50 of the house's own clock and runs on from there.
const CODE_SIGNS = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const ticketCode = (): string => Array.from({ length: 8 }, () => CODE_SIGNS[randomBelow(CODE_SIGNS.length)]).join("");
const digest = (x: string): string => shaHex(sha256(shaUtf8(x.trim().toUpperCase())));
let BORN = Date.now(), NOON = 0;
const now = (): number => NOON + Math.floor((Date.now() - BORN) / 1000);
function startHouse(): BookHouse {
  const zone = C.pack().tz; BORN = Date.now(); NOON = bkAt(bkDate(Math.floor(BORN / 1000), zone), 830, zone);
  return new BookHouse(now, zone, C.pack().currency, { code: ticketCode, digest }, PEOPLE, (e) => { LOG.emit(e.type, e.payload, e.origin); });
}
const word = (w: string): string => t(w === "bo_k_event" ? "bo_k_event" : w === "bo_k_tour" ? "bo_k_tour" : w === "bo_k_class" ? "bo_k_class" : w === "bo_k_stay" ? "bo_k_stay" : "bo_k_appointment");
const clock = (s: number): string => C.clock(s * 1000);
let H: BookHouse;
function seed(): void { H = startHouse(); SAID = null; S.view = "home"; S.typed = ""; }
const codeBox = (): string => `<label class="field" for="tkCode"><span>${esc(t("bo_ticket_code"))}</span><input id="tkCode" data-field="typed" data-sensitive value="${esc(S.typed)}" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr"></label>`;
function home(): string {
  return `<div class="khome" data-wait-area data-shape="tiles">${brandMark(DATA.brand.places, "customer-welcome", S.dark, "kmark")}<h2>${esc(t("bh_hello"))}</h2><p class="sub">${esc(t("bh_hello_sub"))}</p>
    <button type="button" class="kchoice" data-act="scan">${icon("ui-qr")}<span><strong>${esc(t("bh_scan"))}</strong></span></button>${codeBox()}<button type="button" class="primary wide" data-act="check">${esc(t("bh_me"))}</button></div>`;
}
/** A real kiosk reads the ticket with its camera; here a labelled sample ticket goes through the same check. */
const bar = (title: string): string => `<div class="kbar"><button type="button" class="kback" data-act="home" aria-label="${esc(t("back"))}">${icon("ui-arrow-left")}</button><h2>${esc(title)}</h2></div>`;
const scanView = (): string => `${bar(t("bh_scan"))}<p class="sub">${esc(t("bd_sample"))}</p><div class="kpicks">${H.samples.map((s, i) => `<button type="button" class="ghost" data-act="read:${i}">${esc(`${word(s.word)} ${i + 1} · ${t("bo_guests_n", { n: s.guests })}`)}</button>`).join("")}<button type="button" class="ghost" data-act="read:x">${esc(t("bh_other"))}</button></div>`;
function resultView(): string {
  const r = SAID!, b = r.booking ? H.B.get(r.booking) : undefined, room = b?.units.map((u) => H.B.unit(u)).find((u) => u?.kind === "room"), ask = t("bh_ask_desk");
  const says = r.answer === "ok" ? noticeHtml(t, { level: "success", text: t("bh_done") })
    : r.answer === "wait" ? noticeHtml(t, { level: "warning", text: t("bh_wait", { n: Math.max(1, H.waits()) }), how: t("bh_wait_how") })
    : noticeHtml(t, { level: "warning", how: ask, text: r.answer === "used" ? t("bh_already") : r.answer === "early" && b ? t("bh_early_at", { time: clock(b.from - 7200) }) : r.answer === "over" ? t("bo_d_over") : r.answer === "elsewhere" ? t("bo_d_elsewhere") : t("bo_d_not_valid") });
  const more = r.answer !== "ok" ? "" : `${room ? `<p class="kbig">${esc(t("bh_room", { name: `${t("bo_u_room")} ${room.name}` }))}</p>` : b ? `<p class="kbig">${esc(`${clock(b.from)} · ${word(H.B.service(b.service)!.name)}`)}</p>` : ""}${r.to_pay ? `<p class="kbig">${esc(t("bh_pay_desk", { amount: C.money(r.to_pay, H.currency) }))}</p>` : ""}`;
  return `<div class="khome">${r.answer === "ok" ? icon("ui-check", "bigcheck") : ""}${says}${more}<button type="button" class="primary wide" data-act="home">${esc(t("bh_finish"))}</button></div>`;
}
/** One visit at a time (ts/src/visitend.ts): asks "Are you still there?", ends a forgotten visit, and shows the welcome when nobody is here. */
const VE = new VisitEnd({ now: Date.now, place: () => (S.view === "result" && SAID?.answer !== "wait" ? "finished" : S.view === "home" && !S.typed ? "start" : "visit"), busy: () => false, draw: () => draw(), end: () => act("home") });
const veLook = (): VeLook => ({ t, num: (n) => new Intl.NumberFormat(C.locale()).format(n), icon: (id) => icon(id), logo: brandMark(DATA.brand.places, "customer-welcome", S.dark, "kmark"), touch: DM.touch(), still: true, cards: [{ icon: "ui-qr", title: t("bh_scan"), text: t("bh_hello_sub") }] });
const DM = new DeviceMode(DEVICES, "self-order-kiosk");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => { act("home"); }, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "booking.check_in_kiosk", "Check-in kiosk", { short_side: 1080, touch: true, camera: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
const KW = wireKit(KIT, { t, icon: (id, cls) => icon(id, cls), online: () => S.online, redraw: () => draw() });
let REFIT: (() => void) | undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".kiosk"), screens: [$("#screen")], turn: S.turn, width: 420, sidewaysWidth: 680, shape: { width: 1080, height: 1920, device: "self-order-kiosk" } }, REFIT);
/** Back and Forward (NAVIGATION UPDATE 102): the end of a visit clears the trail, so the next person never goes back into it. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => ({ id: S.view, path: "/booking", step: S.view === "home" ? undefined : S.view }), state: S, keys: ["view"], draw: () => draw(), device: "tablet" });
}
function draw(): void { drawScreen(); turnNow(); KW.after($("#screen")); wireNotices($("#screen")); if (S.view === "home") TRAIL?.clear("visit_end"); else TRAIL?.seen(); }
function drawScreen(): void {
  const el = $("#screen"); DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  if (S.view === "result" && !SAID) S.view = "home";
  el.innerHTML = VE.html(veLook()) || (S.view === "scan" ? scanView() : S.view === "result" ? resultView() : home());
  if (VE.state === "ask") el.querySelector<HTMLElement>('[data-act="ve:go"]')?.focus({ preventScroll: true });
}
function look(code: string, how: "hardware" | "by_hand"): void { SAID = H.check(code, "kiosk", S.online, how); S.typed = ""; S.view = "result"; }
function act(a: string): void {
  const [k = "", v = ""] = a.split(":"); if (VE.act(a)) return;
  if (k === "home") { S.view = "home"; S.typed = ""; SAID = null; }
  else if (k === "scan") S.view = "scan";
  else if (k === "read") look(H.samples[Number(v)]?.code ?? "NOTATICKET", "hardware");
  else if (k === "check") { if (S.typed.trim()) look(S.typed, "by_hand"); else { document.getElementById("tkCode")?.focus(); return; } }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["home", "still-there", "welcome-screen", "scan", "checked_in", "to_pay", "your_room", "used", "early", "over", "elsewhere", "not_valid", "too_many"], (k) => {
    seed(); VE.state = "live"; if (k === "still-there" || k === "welcome-screen") { if (k === "still-there") S.view = "scan"; VE.show(k === "still-there" ? "ask" : "welcome"); draw(); return; }
    const n = ["checked_in", "to_pay", "your_room", "used", "early", "over", "elsewhere"].indexOf(k);
    if (k === "scan") S.view = "scan";
    if (n >= 0) act(`read:${n}`);
    if (k === "not_valid") act("read:x");
    if (k === "too_many") for (let i = 0; i < 6; i++) act("read:x");
    draw();
  });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  for (const k of ["pointerdown", "keydown"] as const) document.addEventListener(k, (e) => { if (!e.isTrusted || (e.target as HTMLElement).closest?.("#panel, #stateButtons")) return; if (VE.touch()) { WOKE = Date.now(); if (k === "keydown") { e.preventDefault(); e.stopImmediatePropagation(); } } }, true);
  document.addEventListener("click", (e) => { if (e.isTrusted && Date.now() - WOKE < 700 && (e.target as HTMLElement).closest("#screen")) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);   // the first touch only wakes the screen
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (el.dataset["field"] === "typed") { S.typed = plain(el.value).slice(0, 40); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.target as HTMLElement).id === "tkCode") { e.preventDefault(); act("check"); return; } DEV.key(e); });
  $("#panel").addEventListener("change", (e) => { const el = e.target as HTMLInputElement & HTMLSelectElement; if (DEV.change(el)) return; if (panelChange(el, S, DATA)) panel(); if (el.dataset["ctl"] === "country") seed(); if (S.online) H.back(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined);
    VE.tick(); if (VE.state === "live" && S.view === "result" && SAID?.answer === "wait" && H.waits() > 0 && S.ticks % 3 === 0) draw(); }, 400);
  REFIT = fitRig($("#rig"), 420); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
