/** The LynkPOS payment stand (build section 14; emulator pay.qr_stand): a small customer-facing screen on the counter. The till sends an amount,
 *  or the customer types it, and the code on the screen stands for exactly that payment, for a few minutes and once (ts/src/qrstand.ts). Only
 *  the provider's answer says paid. Nobody is named on it, and it has no staff side, so it has no PIN. The box beside it plays the till and a
 *  phone. Sample data and test money only. */
import { VisitEnd } from "../../../ts/src/visitend.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, newId, panelChange, panelHtml, randomBelow, reducedMotion, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import type { UserState } from "../../../ts/src/pos.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { brandMark } from "../../../ts/src/brand.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { qrSvg } from "../../../ts/src/qr.js";
import { noticeHtml } from "../../../ts/src/errorbox.js";
import { watchNames } from "../../../ts/src/names.js";
import { LiveQrStand, qsKey, type QsAsk } from "../../../ts/src/qrstand.js";

declare const DATA: Build;
const S: PanelState & { ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", ticks: 0 };
/** The language this customer chose, for this visit only. */
let visit = "", typed = "", typing = false, note = "";
const lang = (): string => visit || S.lang, W = new Words(DATA.i18n, lang), t = W.t, OWN = new Words(DATA.i18n, () => S.lang);
const C = new Country(DATA, () => S.country, lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(OWN.t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, OWN.t("no_events")); });
const now = (): number => Math.floor(Date.now() / 1000), rand = (): string => Array.from({ length: 24 }, () => "ABCDEFGHJKMNPQRSTVWXYZ23456789"[randomBelow(30)]).join("");
let Q = new LiveQrStand(now, rand, () => S.online); const pays: Record<string, string> = {};
/** The pay page's own address (catalog/addresses.v1.json): the code travels after the #, which no server ever sees. */
const PAY_AT = "pay.lynkomni.com/link";
const money = (n: number): string => C.money(n), left = (a: QsAsk): string => { const s = Q.left(a); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const btn = (a: string, word: string, main = false): string => `<button type="button"${main ? ' class="primary"' : ""} data-act="${a}">${esc(t(word))}</button>`;

function langHtml(): string { return `<label class="qslang"><span>${esc(t("language"))}</span><select data-in="qslang" data-own-from="languages">${Object.entries(DATA.i18n).map(([k, p]) => `<option value="${esc(k)}" lang="${esc(k)}"${k === lang() ? " selected" : ""}>${esc(p.native)}</option>`).join("")}</select></label>`; }
function keysHtml(): string {
  return `<div class="qs"><h2>${esc(t("qs_type"))}</h2><p class="qsum" role="status">${esc(money(Number(typed || 0)))}</p>${note ? noticeHtml(t, { level: "error", text: t(note), how: t(note === "qs_offline" ? "qs_check" : "qs_type") }) : ""}<div class="qkeys" data-order="fixed" data-why="numbered">${["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => `<button type="button" data-act="key:${d}">${d}</button>`).join("")}<button type="button" data-act="key:back" aria-label="${esc(t("key_clear"))}">${icon("ui-arrow-left")}</button><button type="button" data-act="key:0">0</button><span></span></div>${btn("show", "qs_show", true)}${btn("cancel", "cancel")}</div>`;
}
function screen(): string {
  const a = Q.current(); if (!S.online && a?.state !== "paid" && a?.state !== "paying") return `${langHtml()}<div class="qs">${brandMark(DATA.brand.places, "customer-welcome", S.dark, "cmark")}<h2>${esc(t("sample_shop"))}</h2><p>${esc(t("qs_offline"))}</p></div>`;
  if (!a) return typing ? keysHtml() : `${langHtml()}<div class="qs" data-wait-area data-shape="text">${brandMark(DATA.brand.places, "customer-welcome", S.dark, "cmark")}<h2>${esc(t("sample_shop"))}</h2><p>${esc(t("qs_shop_pay"))}</p>${btn("type", "qs_type", true)}</div>`;
  const sum = `<p class="qsum">${esc(money(a.amount))}</p>`;
  if (a.state === "paid") return `<div class="qs" role="status"><span class="bigcheck">${icon("ui-check")}</span>${sum}<h2>${esc(t("qs_paid"))}</h2></div>`;
  if (a.state === "check") return `<div class="qs" role="status"><span class="bigmark">${icon("ui-user")}</span>${sum}<h2>${esc(t("qs_check"))}</h2></div>`;
  if (a.state === "paying") return `<div class="qs" role="status"><span class="bigmark">${icon("ui-sync")}</span>${sum}<h2>${esc(t("qs_paying"))}</h2><p class="sub">${esc(t("waiting_partner"))}</p></div>`;
  return `${langHtml()}<div class="qs">${sum}${a.state === "failed" ? noticeHtml(t, { level: "warning", text: t("qs_failed") }) : ""}<div class="qsqr">${qrSvg("https://" + PAY_AT + "#" + a.code, t("pay_by_qr"), esc)}</div>${a.state === "failed" ? "" : `<p>${esc(t("qs_scan"))}</p>`}<p class="sub" id="qsleft">${esc(t("qs_left", { t: left(a) }))}</p>${a.from === "customer" ? btn("cancel", "cancel") : ""}</div>`;
}
/** A customer who typed an amount and walked away: asked once, then nothing of theirs stays (ts/src/visitend.ts). The code itself has its own time. */
const VE = new VisitEnd({ now: Date.now, place: () => (Q.current()?.state === "paid" ? "finished" : typing || visit ? "visit" : "start"), busy: () => { const a = Q.current(); return !!a && a.state !== "paid"; }, draw: () => draw(), end: () => { over(); draw(); } });
let WOKE = 0;   // the touch that woke the screen presses nothing
const visitHtml = (): string => VE.html({ t, num: (n) => new Intl.NumberFormat(C.locale()).format(n), icon: (id) => icon(id), logo: brandMark(DATA.brand.places, "customer-welcome", S.dark, "cmark"), touch: DM.touch(), still: reducedMotion(), cards: [] });
/** The till and a phone, played by the tester: what they do reaches the stand as it would through the cloud. */
function till(): string {
  const a = Q.current(), open = a && ["ready", "failed"].includes(a.state), o = OWN.t;
  return `<strong>${esc(o("charge"))}</strong>${[4_500, 12_000].map((n) => `<button type="button" data-act="ask:${n}"${S.online && a?.state !== "paying" ? "" : ` disabled data-why="${esc(o(S.online ? "qs_paying" : "qs_offline"))}"`}>${esc(money(n))}</button>`).join("")}<button type="button" data-act="scan"${open ? "" : ` disabled data-why="${esc(o("qs_type"))}"`}>${esc(o("qs_try"))}</button>${a ? `<button type="button" data-act="cancel"${a.state === "paying" ? ` disabled data-why="${esc(o("qs_paying"))}"` : ""}>${esc(o("new_sale"))}</button>` : ""}`;
}
/** A stand works by touch or by its buttons alone (arrows, OK and Back). */
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t: OWN.t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => { act("cancel"); }, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "pay.qr_stand", "Payment stand", { short_side: 600, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
const KW = wireKit(KIT, { t: OWN.t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
let REFIT: (() => void) | undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".qsbody"), screens: [$("#screen")], turn: S.turn, width: 720, sidewaysWidth: 960, shape: { width: 800, height: 1280, device: "tablet" } }, REFIT);
function draw(): void { drawScreen(); turnNow(); KW.after($("#screen")); }
function drawScreen(): void {
  const el = $("#screen"); DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = visitHtml() || screen(); if (VE.state === "ask") el.querySelector<HTMLElement>('[data-act="ve:go"]')?.focus({ preventScroll: true }); shown = key();
  const tl = $("#till"); applyRoot(tl, OWN); tl.innerHTML = till();
}
let shown = ""; const key = (): string => { const a = Q.current(); return `${a?.id ?? ""}:${a?.state ?? ""}`; };
const over = (): void => { visit = ""; typed = ""; typing = false; note = ""; };
function scan(): void {
  const a = Q.current(); if (!a || !Q.opened(a.code).ok) return; const pay = (pays[a.id] = newId()); LOG.emit("PaymentRecorded", { payment_id: pay, method: "other", amount: a.amount, status: "pending_confirmation", currency: C.pack().currency });
  window.setTimeout(() => { Q.answered(a.id, S.fail ? { ok: false } : { ok: true, amount: a.amount }); LOG.emit("PaymentStatusChanged", { payment_id: pay, to_status: S.fail ? "failed" : "confirmed", source: "provider_callback" }, "server"); KIT.press(S.fail ? "error" : "confirm"); draw(); }, reducedMotion() ? 300 : 1800);
}
function act(a: string): void {
  if (VE.act(a)) return;
  const [k = "", v = ""] = a.split(":");
  if (k === "type") { typing = true; typed = ""; note = ""; } else if (k === "key") { typed = qsKey(typed, v); note = ""; KIT.press("key"); }
  else if (k === "show") { const r = Q.ask(Number(typed), "customer"); if (r.ok) { typing = false; typed = ""; } else { note = r.why === "qs_why_amount" ? "qs_why_amount" : "qs_offline"; KIT.press("error"); } }
  else if (k === "ask") { if (Q.ask(Number(v)).ok) { typing = false; typed = ""; KIT.press("confirm"); } } else if (k === "scan") scan(); else if (k === "cancel") { Q.stop(); if (!Q.current()) over(); }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "fail", "country", "dark", "lang", "turn"], S, OWN, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, OWN.t("no_events"));
  stateButtons($("#stateButtons"), ["welcome", "typing", "nothing_typed", "code", "paying", "paid", "failed", "ask_the_counter", "offline", "still-there", "welcome-screen"], (k) => {
    VE.state = "live";     Q = new LiveQrStand(now, rand, () => S.online); over(); S.online = true; if (k === "typing" || k === "nothing_typed") { typing = true; typed = k === "typing" ? "4500" : ""; if (!typed) note = "qs_why_amount"; }
    if (["code", "paying", "paid", "failed", "ask_the_counter"].includes(k)) { const id = Q.ask(4_500).id!; if (k !== "code") Q.opened(Q.current()!.code); if (k === "paid") Q.answered(id, { ok: true, amount: 4_500 }); if (k === "failed") Q.answered(id, { ok: false }); if (k === "ask_the_counter") Q.answered(id, { ok: true, amount: 4_000 }); }
    if (k === "still-there") typing = true; if (k === "still-there" || k === "welcome-screen") VE.show(k === "still-there" ? "ask" : "welcome"); if (k === "offline") S.online = false; panel(); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; panel(); draw();
  document.addEventListener("click", (e) => { if (Date.now() - WOKE < 600 && (e.target as HTMLElement).closest("#screen")) { WOKE = 0; return; } const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  for (const k of ["pointerdown", "keydown"] as const) document.addEventListener(k, (e) => { if (!e.isTrusted || (e.target as HTMLElement).closest?.("#panel, #stateButtons, #till")) return; if (VE.touch()) { WOKE = Date.now(); if (k === "keydown") { e.preventDefault(); e.stopImmediatePropagation(); } } }, true);
  document.addEventListener("change", (e) => { const el = e.target as HTMLSelectElement; if (el.dataset["in"] === "qslang") { visit = el.value === S.lang ? "" : el.value; draw(); } });
  document.addEventListener("keydown", (e) => { if (typing && !Q.current() && (/^\d$/.test(e.key) || e.key === "Backspace")) { act(`key:${e.key === "Backspace" ? "back" : e.key}`); e.preventDefault(); return; } DEV.key(e); });
  $("#panel").addEventListener("change", (e) => { if (DEV.change(e.target as HTMLElement)) return; if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); visit = ""; draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); const a = Q.current(), el = document.getElementById("qsleft"); if (el && a) el.textContent = t("qs_left", { t: left(a) }); if (key() !== shown) { if (!a) over(); draw(); } VE.tick(); }, 400);
  REFIT = fitRig($("#rig"), 720); turnNow();
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
