/** LynkKiosk: the self-service kiosk (NEW UPDATE 4; build section 3B). One kiosk does three jobs, each from its own engine:
 *  check in or out (LynkAttend, ts/src/attenddesk.ts), take a ticket (LynkQueue) and give an answer (LynkSurvey). It works by
 *  A person also checks a paper, a ticket or a product label by its code (LynkCheck, ts/src/scanview.ts). It works by
 *  touch or by buttons only (arrows, OK and Back move across the on-screen keys), with or without internet. The camera and the
 *  fingerprint reader on the body answer for Face and Finger; a PIN or an IDCN is only ever shown as dots. */
import { MF_NEEDS } from "../../../ts/src/mapphone.js";
import type { MfNeed } from "../../../ts/src/mapphone.js";
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, stateButtons } from "../../../ts/src/emulator.js";
import { turnDevice } from "../../../ts/src/turn.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import type { UserState } from "../../../ts/src/pos.js";
import type { T } from "../../../ts/src/shell.js";
import { brandMark } from "../../../ts/src/brand.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { PeopleHub } from "../../../ts/src/peoplehub.js";
import { doorSamples, atDoor } from "../../../ts/src/attenddesk.js";
import type { AtLook, AtPlan, AtTier } from "../../../ts/src/attenddesk.js";
import { pairCode, quKioskView, quPaper } from "../../../ts/src/queuedesk.js";
import type { QuLook, QuPlan } from "../../../ts/src/queuedesk.js";
import { svKioskView } from "../../../ts/src/surveydesk.js";
import type { SvLook, SvPlan } from "../../../ts/src/surveydesk.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { AccessGate } from "../../../ts/src/permissions.js";
import { ScanCam } from "../../../ts/src/scancam.js";
import { CkScan } from "../../../ts/src/scanview.js";
import { quJourneysHtml } from "../../../ts/src/queuejourneys.js";

import { paymentPayload, salePayload } from "../../../ts/src/pos.js";
import { asciiDigits } from "../../../ts/src/codefield.js";
import { readBar } from "../../../ts/src/barread.js";
import { LiveTill } from "../../../ts/src/tilllive.js";
import { TC_LABEL, TillCart, tcShop, type TcItem } from "../../../ts/src/tillcart.js";
import { LiveSelf } from "../../../ts/src/selflive.js";
import { LiveGoodEye, geDrawn, geGrab } from "../../../ts/src/goodeye.js";
import { SelfPage } from "../../../ts/src/selfview.js";
import { newId, randomBelow } from "../../../ts/src/emulator.js";

declare const DATA: Build & { people: { attend: Record<AtTier, AtPlan>; queue: Record<AtTier, QuPlan>; survey: Record<AtTier, SvPlan> } };
type Mode = "home" | "door" | "tickets" | "answer" | "near" | "check" | "self";
const S: PanelState & { mode: Mode; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", mode: "home", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <E extends HTMLElement>(sel: string): E => document.querySelector(sel) as E;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const PH = new PeopleHub((type, payload, origin) => { LOG.emit(type, payload, origin); }, Date.now, DATA.people.attend, DATA.people.queue, DATA.people.survey);
PH.currency = () => C.pack().currency;
PH.q.ownPrinter = true;                                                 // the kiosk prints tickets from its own slot
const clock = (ms: number): string => new Intl.DateTimeFormat(`${W.htmlLang()}-${C.pack().code}`, { timeZone: C.pack().tz, hour: "2-digit", minute: "2-digit" }).format(ms);
const look = (): AtLook => ({ t, icon, clock, money: (c) => C.money(c, "USD"), online: S.online, partner: !S.realUser, mayManage: false });
/** LynkQueue on the kiosk: the ticket comes out of the slot under the screen, so it is not drawn on the screen too. */
const quLook = (): QuLook => ({ ...look(), place: t("k_place"), powered: `<small class="pb">${esc(t("ppl_qu_powered", { brand: "LynkOmni" }))}</small>`, paper: false, journeys: (d) => quJourneysHtml(d, quLook()) });
/** LynkSurvey on the kiosk: one person at a time, one question a page; saved on the kiosk at once and sent when the link is back. */
const svLook = (): SvLook => ({ ...look(), place: t("k_place"), powered: `<small class="pb">${esc(t("ppl_qu_powered", { brand: "LynkOmni" }))}</small>` });
/** After the PIN the kiosk speaks the person's own language (only the words change, never the steps or the record). */
const SPEAK = { t: (lang: string): T => (k, vars = {}) => (W.isTest() ? t(k, vars) : (DATA.i18n[lang]?.texts[k] ?? DATA.i18n["en"]?.texts[k] ?? k).replace(/\{(\w+)\}/g, (m, v: string) => (v in vars ? String(vars[v]) : m))),
  dir: (lang: string): "ltr" | "rtl" => (W.isTest() ? W.dir() : DATA.i18n[lang]?.dir ?? "ltr"), code: (lang: string): string => (W.isTest() ? "en" : lang), own: (): string => S.lang, native: (lang: string): string => DATA.i18n[lang]?.native ?? lang };

/** Help near the kiosk (MAP 49): it knows its own place, so it never asks a person or a device for a position. Sample places, open ones first. */
let need: MfNeed = "clinic";
const needWord = (k: MfNeed): string => t(k === "clinic" ? "mp_h_clinic" : k === "pharmacy" ? "mp_h_pharmacy" : "mp_h_fuel");
function nearHtml(): string {
  const far = new Intl.NumberFormat(C.locale(), { style: "unit", unit: "kilometer", unitDisplay: "short", maximumFractionDigits: 1 }), list: [string, number, boolean | null][] = need === "clinic" ? [["A", 1.2, true], ["C", 1.9, null], ["B", 0.8, false]] : need === "pharmacy" ? [["A", 0.4, true], ["B", 1.6, false]] : [["A", 2.2, true]];
  return `<div class="khome knear"><div class="kneeds">${MF_NEEDS.map((k) => `<button type="button" class="kchoice" data-act="near:${k}" aria-pressed="${k === need}"><span><strong>${esc(needWord(k))}</strong></span></button>`).join("")}</div>${list.map(([n, km, open]) => `<div class="kfound"><strong>Sample ${n}</strong><span>${esc(`${far.format(km)} · ${t(open === null ? "mp_h_unknown" : open ? "mp_v_open" : "mp_v_closed")}`)}</span></div>`).join("")}</div>`;
}
/** LynkCheck on the kiosk: anyone checks a paper, a ticket or a label, with no account; nobody is let in here and nothing is kept. */
const CAM = new ScanCam(new AccessGate({ root: () => $("#screen"), t: () => t, device: "customer", where: "android", icon: (id) => icon(id), deviceOn: () => KIT.access }), (text) => { void CHECK.read(text); }, () => draw());
/** Self-checkout (LynkPOS): the sample shop's goods with their own codes, and apples by the kilogram with a label of the scale. */
const LOOSE: Record<string, { no: string; drawn: "apples" | "bananas" | "tomatoes"; grams: number }> = { p_apples: { no: "2345", drawn: "apples", grams: 640 }, p_bananas: { no: "2346", drawn: "bananas", grams: 820 }, p_tomatoes: { no: "2347", drawn: "tomatoes", grams: 510 } };
const GOODS: TcItem[] = ([["p_bread", 1000, "food", "6001234500055", 400], ["p_milk", 600, "drinks", "6001234500079", 520], ["p_rice", 1500, "food", "6001234500017", 1010], ["p_wine", 8000, "drinks", "6001234500130", 1300], ["p_apples", 1800, "food", "6001234500147", 0], ["p_bananas", 1200, "food", "6001234500154", 0], ["p_tomatoes", 1500, "food", "6001234500161", 0]] as const).map(([name, price, category, barcode]) => ({ id: newId(), name, price, category, barcode, ...(name === "p_wine" ? { age: 18 } : {}), ...(name in LOOSE ? { scale: LOOSE[name]!.no } : {}) }));
const GRAMS: Record<string, number> = { p_bread: 400, p_milk: 520, p_rice: 1010, p_wine: 1300 }, nowSec = (): number => Math.floor(Date.now() / 1000), good = (sku: string): TcItem | undefined => GOODS.find((g) => g.id === sku);
const STILL = new LiveTill(tcShop({ items: GOODS, people: [{ person: "s-self", role: "cashier" }], currency: "", offers: [{ id: "tp_s_offer", kind: "n_for", from: 0, to: 9e9, skus: [GOODS[0]!.id], n: 3, price: 2400 }] }), "K5", nowSec);
const SELF = new LiveSelf(STILL, nowSec, () => randomBelow(10_000), (sku) => GRAMS[good(sku)?.name ?? ""] ?? 0), SOLD = new TillCart(STILL, () => GOODS, () => "shopper"); let off = false, receipts = 0;
/** The camera above the scale, taught the sample goods as a member of staff would: six drawn looks each. */
const PLATE = new LiveGoodEye(); for (const [name, x] of Object.entries(LOOSE)) for (let i = 1; i <= 6; i++) PLATE.teach(GOODS.find((g) => g.name === name)!.id, geDrawn(x.drawn, i));
const SPAGE: SelfPage = new SelfPage(SELF, { t: (k, v) => t(k, v), icon: (id) => icon(id), money: (n) => C.money(n), weight: (g) => new Intl.NumberFormat(C.locale(), { style: "unit", unit: "gram" }).format(g), name: (sku) => t(good(sku)?.name ?? "p_bread"), online: () => S.online, camera: () => EYE.view(), redraw: () => draw(), signal: (yes) => KIT.press(yes ? "confirm" : "error"), digits: (x) => asciiDigits(x),
  eye: PLATE, grab: () => { const v = document.getElementById("sfVideo") as HTMLVideoElement | null; SELF.plate ??= 500; return v ? geGrab(v) : null; }, price: (sku) => `${C.money(good(sku)?.price ?? 0)} / ${new Intl.NumberFormat(C.locale(), { style: "unit", unit: "kilogram" }).format(1)}`,
  plates: () => Object.entries(LOOSE).map(([name, x]) => ({ name: t(name), grams: x.grams, pic: () => geDrawn(x.drawn, 50 + randomBelow(500)) })),
  samples: () => [...GOODS.slice(0, 4).map((g) => ({ code: g.barcode ?? "", name: t(g.name) })), { code: TC_LABEL, name: t("p_apples") }],
  paid: () => { const s = SELF.basket(), p = s?.pays.find((x) => x.state === "confirmed"); if (s && p) LOG.emit("PaymentConfirmed", { payment_id: payId, provider_reference: "SAMPLE" }, "server"); } });
const EYE = new ScanCam(new AccessGate({ root: () => $("#screen"), t: () => t, device: "customer", where: "android", icon: (id) => icon(id), deviceOn: () => KIT.access }), (text) => { SPAGE.read(text); }, () => draw(), "sfVideo", readBar);
let payId = "";
/** The payment went to the provider: the sale and its payment are written, and only the provider's answer confirms it. */
function selfPay(): void {
  const s = SELF.basket(), p = s?.pays.find((x) => x.state === "waiting"); if (!s || !p || payId === p.id + s.id) return; SOLD.resume(s.id); const sale = salePayload({ lines: () => SOLD.lines().map((l) => ({ ...l, product: { ...l.product, name: t(l.product.name) } })) }, newId(), `K5-${++receipts}`, C.pack().currency);
  LOG.emit("SaleRecorded", sale); const q = paymentPayload(newId(), sale.sale_id, p.way as "card", p.amount); payId = q.payment_id; LOG.emit("PaymentRecorded", q); window.setTimeout(() => SPAGE.answered(!S.fail), 1600);
}
/** A member of staff answers on their own device; here the tester plays them. */
function selfStaff(yes: boolean): void { const w = SELF.waiting(); if (!w) return; SELF.answer(w.id, yes, "s-self"); if (yes) off = false; SPAGE.told(w); }
const CHECK = new CkScan({ t, icon, now: () => Math.floor(Date.now() / 1000), day: (s) => new Date(s * 1000).toISOString().slice(0, 10), online: () => S.online, lang: () => W.htmlLang(), redraw: () => draw(), camera: () => CAM.view(), signal: (good) => KIT.press(good ? "confirm" : "error") }, undefined, "ck:scan:", false);
function home(): string {
  return `<div class="khome" data-wait-area data-shape="tiles">${brandMark(DATA.brand.places, "customer-welcome", S.dark, "kmark")}<h2>${esc(t("k_welcome"))}</h2><p class="sub">${esc(t("k_choose"))}</p>
    <button type="button" class="kchoice" data-act="go:door">${icon("product-attend")}<span><strong>${esc(t("k_attend"))}</strong><span>${esc(t("k_attend_sub"))}</span></span></button>
    <button type="button" class="kchoice" data-act="go:self">${icon("product-pos")}<span><strong>${esc(t("slf_title"))}</strong><span>${esc(t("slf_hint"))}</span></span></button>
    <button type="button" class="kchoice" data-act="go:tickets">${icon("product-queue")}<span><strong>${esc(t("k_ticket"))}</strong><span>${esc(t("k_ticket_sub"))}</span></span></button>
    <button type="button" class="kchoice" data-act="go:answer">${icon("product-survey")}<span><strong>${esc(t("k_answer"))}</strong><span>${esc(t("k_answer_sub"))}</span></span></button>
    <button type="button" class="kchoice" data-act="go:check">${icon("product-check")}<span><strong>${esc(t("of_page_ck_scan"))}</strong><span>${esc(t("kc_code"))}</span></span></button>
    <button type="button" class="kchoice" data-act="go:near">${icon("product-map")}<span><strong>${esc(t("mp_h_near"))}</strong><span>${esc(MF_NEEDS.map((k) => needWord(k)).join(" · "))}</span></span></button></div>`;
}
const bar = (title: string, tt: T = t, attrs = ""): string => `<div class="kbar"${attrs}><button type="button" class="kback" data-act="go:home" aria-label="${esc(tt("k_home"))}">${icon("ui-arrow-left")}</button><h2>${esc(title)}</h2></div>`;
function screen(): string {
  if (S.mode === "door") {                                                // once the person is known, the whole kiosk speaks their language
    const m = PH.att.door.ownLang ? null : PH.att.door.member, tt = m ? SPEAK.t(m.lang) : t, attrs = m ? ` lang="${esc(SPEAK.code(m.lang))}" dir="${SPEAK.dir(m.lang)}"` : "";
    return bar(tt("k_attend"), tt, attrs) + atDoor(PH.att, look(), SPEAK, true);
  }
  if (S.mode === "self") { const told = SELF.told(); SELF.bag = told === null ? null : told + (off ? 250 : 0); return `${bar(t("slf_title"))}<div class="slf">${SPAGE.html()}</div>`; }
  if (S.mode === "tickets") return bar(t("k_ticket")) + quKioskView(PH.q, quLook());
  if (S.mode === "answer") return bar(t("k_answer")) + svKioskView(PH.s, svLook());
  if (S.mode === "check") return `${bar(t("of_page_ck_scan"))}<div class="of-phone">${CHECK.html()}</div>`;
  if (S.mode === "near") return bar(t("mp_h_near")) + nearHtml();
  return home();
}
/** Touch or buttons only (DEVICE 48.17.14): a kiosk with physical buttons works with arrows, OK and Back alone. */
const DM = new DeviceMode(DEVICES, "self-order-kiosk");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => { act("go:home"); }, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A): the connect request, the disconnected and locked screens,
 *  practice mode, key tones and vibration, the hardware helper and the delivery menu. */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "queue.kiosk", "Entrance kiosk", { short_side: 1080, touch: true, camera: true, speaker: true, device_print: true, hardware: ["ticket_printer"] }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
const KW = wireKit(KIT, { t, icon: (id, cls) => icon(id, cls), online: () => S.online, redraw: () => draw() });
let REFIT: (() => void) | undefined;
/** Turning (owner, 2026-11-26): Upright or Sideways from the panel; the body takes its turned shape and the screen its layout. */
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".kiosk"), screens: [$("#screen")], turn: S.turn, width: 420, sidewaysWidth: 680, shape: { width: 1080, height: 1920, device: "self-order-kiosk" } }, REFIT);
/** Back and Forward (NAVIGATION UPDATE 102): a visit is the kiosk's start and the one thing a person came for; going back to the
 *  start ends the visit and clears the trail, so the next person never goes back into someone else's visit. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (S.mode === "door" ? { id: "door", path: "/attendance/door" } : S.mode === "self" ? { id: "self", path: "/pos/basket" } : { id: S.mode, path: "/queue/kiosk", step: S.mode === "home" ? undefined : S.mode }),
    state: S, keys: ["mode"], draw: () => draw(), device: "tablet" });
}
function draw(): void { drawScreen(); turnNow(); KW.after($("#screen")); if (S.mode !== "check") CAM.off(); if (S.mode !== "self") { EYE.off(); if (SELF.sale) SPAGE.leave(); } if (S.mode === "home") TRAIL?.clear("visit_end"); else TRAIL?.seen(); }
function drawScreen(): void {
  const el = $("#screen"); DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = screen();
  $("#hint").innerHTML = S.mode === "door" ? doorSamples(PH.att, t).map((x) => esc(x)).join("<br>") : S.mode === "self" && SELF.waiting() ? `${esc(t("slf_desk"))}<br><button type="button" class="kstaff" data-act="sfstaff:1">${esc(t("slf_yes"))}</button> <button type="button" class="kstaff" data-act="sfstaff:0">${esc(t("slf_no"))}</button>` : "";
  $("#cam").setAttribute("aria-label", t("k_camera")); $("#reader").setAttribute("aria-label", t("k_reader"));
  const paper = $("#paper"), tk = S.mode === "tickets" ? PH.q.tk(PH.q.kioskDone) : undefined;
  paper.hidden = !tk; paper.innerHTML = tk ? quPaper(PH.q, tk, { ...quLook(), paper: true }) : "";
}
function act(a: string): void {
  if (a.startsWith("at:")) PH.att.act(a, { online: S.online, partner: !S.realUser });
  else if (a.startsWith("qu:")) PH.q.act(a, { online: S.online, partner: !S.realUser, pairCode, redraw: draw });
  else if (a.startsWith("sv:")) PH.s.act(a, { online: S.online, partner: !S.realUser, redraw: draw });
  else if (a === "go:answer") { S.mode = "answer"; PH.s.restartKiosk(); }
  else if (a === "go:tickets") { S.mode = "tickets"; PH.q.kioskDone = null; PH.q.refused = ""; }
  else if (a === "go:door") { S.mode = "door"; PH.att.doorReset(); }
  else if (a.startsWith("sf:")) { if (SPAGE.act(a) === "end") S.mode = "home"; selfPay(); }
  else if (a.startsWith("sfstaff:")) { selfStaff(a.endsWith("1")); return; }
  else if (a === "go:self") { S.mode = "self"; off = false; SPAGE.begin(); }
  else if (a.startsWith("ck:scan:")) CHECK.act(a.slice(8));
  else if (a === "go:check") { S.mode = "check"; CHECK.reset(); }
  else if (a === "go:near") { S.mode = "near"; need = "clinic"; } else if (a.startsWith("near:")) need = a.slice(5) as MfNeed;
  else if (a === "go:home") { S.mode = "home"; PH.att.doorReset(); CHECK.reset(); }
  draw();
}
function panel(): void {
  const box = (id: string, on: boolean, label: string): string => `<label><input type="checkbox" data-kctl="${id}" ${on ? "checked" : ""}> <span>${esc(label)}</span></label>`;
  $("#panel").innerHTML = panelHtml(["online", "fail", "country", "dark", "lang", "turn"], S, W, C) + `<div class="ctl-extra">${box("face", PH.att.readers.face, t("k_camera"))}${box("finger", PH.att.readers.finger, t("k_reader"))}</div>` + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  const eric = PH.members.find((m) => m.set === "idcn"), aline = PH.members.find((m) => m.set === "finger_idcn");
  const typePin = (pin: string): void => { S.mode = "door"; PH.att.doorReset(); PH.att.doorDir("in"); for (const d of pin) PH.att.doorDigit(d); };
  stateButtons($("#stateButtons"), ["home", "door", "door-finger", "door-idcn", "door-done", "self", "self-loose", "self-help", "self-done", "tickets", "ticket-taken", "answer", "answer-done", "check", "check-answer", "near"], (k) => {
    for (const m of PH.members) if (m.state === "in") m.state = "out";            // each state starts from an empty building
    PH.q.kioskDone = null;
    if (k === "home") S.mode = "home";
    else if (k === "near") S.mode = "near";
    else if (k.startsWith("self")) { S.mode = "self"; SPAGE.leave(); off = false; SPAGE.begin(); if (k === "self-loose") { SPAGE.act("sf:loose"); SPAGE.act("sf:plate:0"); } else if (k !== "self") { for (const g of GOODS.slice(0, 2)) SELF.scan(g.barcode ?? ""); SELF.scan(TC_LABEL); } if (k === "self-help") SELF.call(); if (k === "self-done") { SELF.pay("card"); const w = SELF.waiting(); if (w) { SELF.answer(w.id, true, "s-self"); SELF.pay("card"); } const s = SELF.basket()!; STILL.answer(s.id, s.pays[0]!.id, "confirmed"); } }
    else if (k === "check" || k === "check-answer") { act("go:check"); if (k === "check-answer") act("ck:scan:try:real"); return; }
    else if (k === "tickets") S.mode = "tickets";
    else if (k === "ticket-taken") { S.mode = "tickets"; act("qu:kiosk:SRV"); return; }
    else if (k === "answer") { S.mode = "answer"; PH.s.restartKiosk(); }
    else if (k === "answer-done") { S.mode = "answer"; PH.s.restartKiosk(); act("sv:k:5"); act("sv:knext"); act("sv:k:ppl_sv_c_under5:c"); act("sv:knext"); act("sv:k:yes:c"); act("sv:knext"); return; }
    else if (k === "door") { S.mode = "door"; PH.att.doorReset(); }
    else if (k === "door-finger" && aline) { PH.att.readers.finger = true; typePin(aline.pin); }
    else if (eric) { typePin(eric.pin); if (k === "door-done") { for (const d of eric.idcn) PH.att.doorDigit(d); PH.att.pickChecker(aline?.name ?? ""); PH.att.doorIdcn(); } }
    draw();
  });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  $("#screen").addEventListener("input", (e) => { const el = e.target as HTMLTextAreaElement; if ((el.dataset["in"] ?? "").startsWith("sv:")) PH.s.input(el.dataset["in"]!, el.value); else if (el.dataset["in"] === "sf:code") SPAGE.input(el.value); else if ((el.dataset["in"] ?? "").startsWith("ck:scan:")) CHECK.input(el.dataset["in"]!.slice(8), el.value); });
  $("#screen").addEventListener("change", (e) => { const el = e.target as HTMLSelectElement; if (el.dataset["act"] === "ppl:checker") { PH.pickChecker(el.value); draw(); } });
  $("#cam").addEventListener("click", () => { if (PH.door.out?.means === "face") act(PH.att.readers.face ? "at:readerok" : "at:readerbroken"); });
  $("#reader").addEventListener("click", () => { if (PH.door.out?.means === "finger") act(PH.att.readers.finger ? "at:readerok" : "at:readerbroken"); });
  $("#panel").addEventListener("change", (e) => {
    const el = e.target as HTMLInputElement & HTMLSelectElement;
    if (el.dataset["kctl"] === "face" || el.dataset["kctl"] === "finger") { PH.att.readers[el.dataset["kctl"] as "face" | "finger"] = el.checked; draw(); return; }
    if (DEV.change(el)) return;
    if (panelChange(el, S, DATA)) panel(); draw();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.target as HTMLElement).id === "sfCode") { act("sf:add"); e.preventDefault(); return; }
    if (DEV.key(e)) return;
    if ((e.target as HTMLElement).closest("input,select,textarea")) return;
    if (S.mode !== "door") return;
    if (/^\d$/.test(e.key)) { act(`at:digit:${e.key}`); e.preventDefault(); }
    else if (e.key === "Backspace") { act("at:doorback"); e.preventDefault(); }
    else if (e.key === "Enter" && !(e.target as HTMLElement).closest("button")) { act(PH.door.step === "done" ? "at:doornext" : "at:idcn"); e.preventDefault(); }
  });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); }, 400);
  REFIT = fitRig($("#rig"), 420); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
