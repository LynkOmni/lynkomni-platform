/** LynkKiosk: the self-service kiosk (NEW UPDATE 4; build section 3B), with a help chat (ts/src/kioskhelp.ts). One kiosk does three jobs, each from its own engine:
 *  check in or out (LynkAttend, ts/src/attenddesk.ts), take a ticket (LynkQueue) and give an answer (LynkSurvey). It works by
 *  A person also checks a paper, a ticket or a product label by its code (LynkCheck, ts/src/scanview.ts). It works by
 *  touch or by buttons only (arrows, OK and Back move across the on-screen keys), with or without internet. The camera and the
 *  fingerprint reader on the body answer for Face and Finger; a PIN or an IDCN is only ever shown as dots. */
import { MF_NEEDS } from "../../../ts/src/mapphone.js";
import type { MfNeed } from "../../../ts/src/mapphone.js";
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, newId, panelChange, panelHtml, publicId, randomBelow, reducedMotion, stateButtons } from "../../../ts/src/emulator.js";
import { turnDevice } from "../../../ts/src/turn.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import type { UserState } from "../../../ts/src/pos.js";
import type { T } from "../../../ts/src/shell.js";
import { brandMark, markFor } from "../../../ts/src/brand.js";
import { setBrandPlaceholders } from "../../../ts/src/avatar.js";
import { dlHead, dressDevice } from "../../../ts/src/devicelook.js";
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
import { LiveVisits, vpAct, vpInput, vpKioskHtml } from "../../../ts/src/visitorlive.js";
import { ideasQrHtml } from "../../../ts/src/ideasqr.js";
import { RealHere } from "../../../ts/src/realhere.js";
import { TrackHere } from "../../../ts/src/trackhere.js";
import { Tracking } from "../../../ts/src/tracking.js";
import type { View } from "../../../ts/src/tracking.js";
import { REGISTER } from "../../../ts/src/tracking.generated.js";
import { screenName } from "../../../ts/src/screenname.js";
import { PlaceChat } from "../../../ts/src/placechat.js";
import { chatToEnd, setChatPictures } from "../../../ts/src/chatview.js";
import { CHAT } from "../../../ts/src/chat.generated.js";
import type { ChatRegister } from "../../../ts/src/chat.js";
import { AskHere, ahSample } from "../../../ts/src/askhere.js";
import { menuOrder } from "../../../ts/src/navigation.js";
import { ReadAloud, readAloudHtml, readAloudNote } from "../../../ts/src/readaloud.js";
import { VisitEnd } from "../../../ts/src/visitend.js";
import type { VeLook } from "../../../ts/src/visitend.js";
import { watchNames } from "../../../ts/src/names.js";
import { AccessGate } from "../../../ts/src/permissions.js";
import { ScanCam } from "../../../ts/src/scancam.js";
import { BadgeAsk } from "../../../ts/src/badgeask.js";
import { CkScan } from "../../../ts/src/scanview.js";
import { LiveEssential, esSample } from "../../../ts/src/essentiallive.js";
import { ES_SERVICES } from "../../../ts/src/essential.js";
import { EssentialView } from "../../../ts/src/essentialview.js";
import { countryNamer, phoneFieldHtml, wireFields } from "../../../ts/src/fields.js";
import type { FieldCtx } from "../../../ts/src/fields.js";
import { HelpCalls, hcAskHtml } from "../../../ts/src/helpcall.js";
import { KioskHelp } from "../../../ts/src/kioskhelp.js";
import type { KhJob } from "../../../ts/src/kioskhelp.js";
import { wireNotices } from "../../../ts/src/errorbox.js";
import { quJourneysHtml } from "../../../ts/src/queuejourneys.js";

import { betAdultAge } from "../../../ts/src/betting.js";
import { BetSelfView, bfSample } from "../../../ts/src/betself.js";

declare const DATA: Build & { people: { attend: Record<AtTier, AtPlan>; queue: Record<AtTier, QuPlan>; survey: Record<AtTier, SvPlan> } };
type Mode = "home" | "visitor" | "door" | "tickets" | "answer" | "near" | "ask" | "track" | "chat" | "real" | "check" | "badge" | "provider" | "bet" | "help";
const S: PanelState & { mode: Mode; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", mode: "home", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <E extends HTMLElement>(sel: string): E => document.querySelector(sel) as E;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
/** The business's own look on this device (106.9): a sample shop's name and colour, switched on from the panel. */
setBrandPlaceholders({ person: "", business: markFor(DATA.brand.places, "placeholder-picture", false).svg, cover: "", edit: "" });
let OWN = false;
const own = (): { name: string; colour: string } | null => (OWN ? { name: t("k_place"), colour: "#15803D" } : null);
/** The kiosk's own tickets, found again without internet (ts/src/trackhere.ts). */
const HERE = new Tracking(REGISTER);
const PH = new PeopleHub((type, payload, origin) => { LOG.emit(type, payload, origin); if (type.startsWith("Ticket")) HERE.apply({ type, payload, at: Date.now() / 1000 }, "kiosk"); }, Date.now, DATA.people.attend, DATA.people.queue, DATA.people.survey);
PH.currency = () => C.pack().currency;
PH.q.ownPrinter = true;                                                 // the kiosk prints tickets from its own slot
/** Visitors invited before the day: one sample visit, with the business's paper to read and sign. */
const VISIT = new LiveVisits({ now: Date.now, tz: () => C.pack().tz, id: newId, digits: (n) => Array.from({ length: n }, () => randomBelow(10)).join(""), people: () => PH.att.people,
  signIn: (v, doc, waits) => { PH.att.vdraft = { name: v.name, host: v.host, doc, guardian: false }; PH.att.visitorIn(waits); return PH.att.visitors[0]!.id; }, emit: (type, payload) => { LOG.emit(type, payload, "server"); } });
function visitSample(): void {
  if (VISIT.visits.length) return; const d = VISIT.today(), h = PH.att.people[1]; if (!h) return;
  VISIT.setPaper(t("vp_paper"), t("ppl_at_fire_note")); VISIT.invite({ names: ["Ama Mensah", "Kofi Boateng"], host: h.id, from: d, until: d, start: 0, end: 1439, paper: true }, { id: h.id, boss: true }); if (VISIT.visits[1]) VISIT.checkName(VISIT.visits[1].name, "Sample");
}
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
let need: MfNeed = "clinic", WOKE = 0;
const needWord = (k: MfNeed): string => t(k === "clinic" ? "mp_h_clinic" : k === "pharmacy" ? "mp_h_pharmacy" : "mp_h_fuel");
function nearHtml(): string {
  const far = new Intl.NumberFormat(C.locale(), { style: "unit", unit: "kilometer", unitDisplay: "short", maximumFractionDigits: 1 }), list: [string, number, boolean | null][] = need === "clinic" ? [["A", 1.2, true], ["C", 1.9, null], ["B", 0.8, false]] : need === "pharmacy" ? [["A", 0.4, true], ["B", 1.6, false]] : [["A", 2.2, true]];
  return `<div class="khome knear"><div class="kneeds">${MF_NEEDS.map((k) => `<button type="button" class="kchoice" data-act="near:${k}" aria-pressed="${k === need}"><span><strong>${esc(needWord(k))}</strong></span></button>`).join("")}</div>${list.map(([n, km, open]) => `<div class="kfound"><strong>Sample ${n}</strong><span>${esc(`${far.format(km)} · ${t(open === null ? "mp_h_unknown" : open ? "mp_v_open" : "mp_v_closed")}`)}</span></div>`).join("")}</div>`;
}
/** Pay a provider at the kiosk (blueprint 85): one person at a time, nothing kept for the next; loans, insurance, savings and sending
 *  money are not sold here, because they need the person's own account. Sample providers whose names say so. */
const PV_SOLD = ES_SERVICES.filter((s) => !("partner_decides" in s && s.partner_decides) && !("step_up" in s && s.step_up)).map((s) => s.id);
let PV_DIGITS = "", PV_FULL = "", PV: EssentialView | null = null;
const pvFields = (): FieldCtx => ({ t, lang: C.locale(), packs: DATA.packs as unknown as FieldCtx["packs"], packOrder: DATA.packOrder, countryName: countryNamer(C.locale(), DATA.packs as unknown as FieldCtx["packs"], C.pack().code), onPhone: (_id, v) => { PV_DIGITS = v.digits; PV_FULL = v.valid ? v.international : ""; } });
function pvView(): EssentialView {
  if (PV) return PV;
  const cur = C.pack().currency, dec = new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 2, now = (): number => Math.floor(Date.now() / 1000), country = C.pack().code;
  const k = new LiveEssential(esSample(country, cur, 10 ** dec * (dec ? 1 : 100), Math.floor(now() / 86400)), "visitor", now, () => null, { ready: () => !S.realUser });
  return (PV = new EssentialView(k, { t, icon: (id) => icon(id), lang: () => (W.isTest() ? "en" : S.lang), prefix: "es:", online: () => S.online, country: () => country, now, money: (n, c) => new Intl.NumberFormat(C.locale(), { style: "currency", currency: c }).format(n / 10 ** dec), decimals: () => dec,
    phone: (id, label, land) => phoneFieldHtml(pvFields(), { id, label, country: land, digits: PV_DIGITS }), number: () => PV_FULL || null, chip, copy: () => { /* the kiosk prints the code */ }, classes: { secondary: "ghost", note: "es-note", field: "es-field" }, till: { only: () => PV_SOLD, cash: false },
    pay: (_b, answer) => { window.setTimeout(() => answer(S.online && !S.fail), 1500); }, stepUp: (then) => then(), draw: () => draw() }));
}
const pvReset = (): void => { PV?.quiet(); PV = null; PV_DIGITS = ""; PV_FULL = ""; };
/** Preparing a bet at the kiosk (blueprint 86), only in a betting shop: closed until staff at the counter checked the person's age; the slot
 *  prints a code, the money is paid at the counter, and every 30 minutes the screen stops and asks. Sample games and tickets. */
let BF_SHOP = false, BF: BetSelfView | null = null, BF_STAFF = 0;
function bfView(): BetSelfView {
  if (BF) return BF;
  const cur = C.pack().currency, dec = new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 2, now = (): number => Math.floor(Date.now() / 1000);
  return (BF = new BetSelfView(bfSample(now, 10 ** dec * (dec ? 1 : 100), betAdultAge(null)), { t, icon: (id) => icon(id), lang: () => (W.isTest() ? "en" : S.lang), prefix: "bf:", online: () => S.online, ready: () => !S.realUser, money: (n) => new Intl.NumberFormat(C.locale(), { style: "currency", currency: cur }).format(n / 10 ** dec),
    when: (x) => new Intl.DateTimeFormat(C.locale(), { dateStyle: "medium" }).format(x * 1000), hour: (x) => clock(x * 1000), days: (n) => new Intl.NumberFormat(C.locale(), { style: "unit", unit: "day", unitDisplay: "long" }).format(n), chip, draw: () => draw(), classes: { primary: "primary", secondary: "ghost" } }, false));
}
const bfReset = (): void => { window.clearTimeout(BF_STAFF); BF?.quiet(); BF = null; };
/** The staff's answer from the counter (a sample: in use the betting counter sends it). */
const bfStaff = (): void => { window.clearTimeout(BF_STAFF); BF_STAFF = window.setTimeout(() => { if (S.mode === "bet" && S.online) { bfView().staffOpened(); draw(); } }, 4000); };
/** LynkCheck on the kiosk: anyone checks a paper, a ticket or a label, with no account; nobody is let in here and nothing is kept. */
const CAM = new ScanCam(new AccessGate({ root: () => $("#screen"), t: () => t, device: "customer", where: "android", icon: (id) => icon(id), deviceOn: () => KIT.access }), (text) => { void CHECK.read(text); }, () => draw());
const BADGE = new BadgeAsk({ t, icon, now: () => Math.floor(Date.now() / 1000), online: () => S.online }, "bg:");
const CHECK = new CkScan({ t, icon, now: () => Math.floor(Date.now() / 1000), day: (s) => new Date(s * 1000).toISOString().slice(0, 10), online: () => S.online, lang: () => W.htmlLang(), redraw: () => draw(), camera: () => CAM.view(), signal: (good) => KIT.press(good ? "confirm" : "error") }, undefined, "ck:scan:", false);
/** Help from the staff while betting or buying (LIVE ALERTS 122.4): the counter gets one alert. The staff are played by a sample helper;
 *  the call ends when the person leaves. */
const STAFF_CALL = new HelpCalls({ now: () => Math.floor(Date.now() / 1000), line: () => ["s1"], say: (type, payload) => LOG.emit(type, payload, "device") }); let CALLED = "";
const staffAskHtml = (): string => { const c = STAFF_CALL.all.find((x) => x.id === CALLED); return hcAskHtml(t, c ? STAFF_CALL.state(c) : null, { act: "hc:ask", icon: icon("ui-user") }); };
const staffAsk = (going = false): void => { const id = CALLED = STAFF_CALL.ask(S.mode === "bet" ? "betting" : "buying", t("nm_kiosk")); const go = (): void => { if (CALLED === id) { STAFF_CALL.step(id, "going", "s1"); draw(); } }; if (going) go(); else window.setTimeout(go, 6000); };
/** What the kiosk does, in the order of its first screen. The help chat opens the same ones. */
interface HomeJob extends KhJob { icon: string }
const JOBS = (): HomeJob[] => [{ go: "go:door", icon: "product-attend", title: t("k_attend"), sub: t("k_attend_sub") }, { go: "go:visitor", icon: "ui-user", title: t("vp_k_visitor"), sub: t("vp_k_type") }, { go: "go:tickets", icon: "product-queue", title: t("k_ticket"), sub: t("k_ticket_sub") },
  { go: "go:answer", icon: "product-survey", title: t("k_answer"), sub: t("k_answer_sub") }, { go: "go:track", icon: "ui-qr", title: t("kt_title"), sub: t("kt_sub") }, { go: "go:real", icon: "ui-check", title: t("rh_title"), sub: t("rh_sub") },
  { go: "go:ask", icon: "product-assist", title: t("ah_title"), sub: t("ah_sub") }, { go: "go:chat", icon: "product-chat", title: t("pl_title"), sub: t("pl_sub") }, { go: "go:badge", icon: "ui-user", title: t("kg_title"), sub: t("kg_number") }, { go: "go:check", icon: "product-check", title: t("of_page_ck_scan"), sub: t("kc_code") },
  { go: "go:provider", icon: "product-essential", title: t("k_pay"), sub: t("nm_essential") }, ...(BF_SHOP ? [{ go: "go:bet", icon: "product-bet", title: t("bf_prepare"), sub: t("nm_bet") }] : []),
  { go: "go:near", icon: "product-map", title: t("mp_h_near"), sub: MF_NEEDS.map((k) => needWord(k)).join(" · ") }];
/** The help chat (CHAT IDENTITY 119): LynkAssist first, a person from LynkSupport one tap away, nothing kept for the next person. The
 *  support side is played by a sample helper; in use its news comes from the cloud. */
setChatPictures(DATA.brand.identity);
let HELP_STEPS: number[] = [], HELP_SHUT = false;
const helpLater = (ms: number, run: () => void): void => { HELP_STEPS.push(window.setTimeout(() => { if (S.mode === "help" && S.online) { run(); draw(); } }, ms)); };
const helpOff = (): void => { HELP_STEPS.forEach((x) => window.clearTimeout(x)); HELP_STEPS = []; };
const helpShut = (): void => HELP.heard({ closed: new Intl.DateTimeFormat(C.locale(), { weekday: "long", hour: "numeric", minute: "2-digit" }).format(new Date(2027, 0, 4, 7)) });
const HELP: KioskHelp = new KioskHelp({ reg: CHAT, jobs: JOBS, online: () => S.online, now: () => Math.floor(Date.now() / 1000),
  look: () => ({ t, icon: (id, cls) => icon(id, cls), chip: (s) => chip(s as UserState), clock, reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches }),
  door: { ask: () => { if (HELP_SHUT) { helpLater(600, () => helpShut()); return; }
      helpLater(2500, () => HELP.heard({ finding: "next" })); helpLater(4500, () => HELP.heard({ joined: "Ama" })); helpLater(6500, () => HELP.heard({ said: t("kh_x_person", { name: "Ama" }) })); },
    say: () => helpLater(2500, () => HELP.heard({ said: t("kh_x_answer") })), leave: helpOff } });
/** Track an order at the kiosk: a sample order on its way, from the same engine the customer's own page uses. */
const SAMPLE = { order: publicId("ORD"), pay: "https://pay.lynkomni.com/r/" + publicId("RCP") };
function sampleOrder(): View | null {
  const tr = new Tracking(REGISTER), at = Date.now() / 1000 - 1800, order = newId(), delivery = newId(), eta = new Date((at + 3600) * 1000).toISOString().slice(0, 19) + "Z";
  const ev = (type: string, payload: Record<string, unknown>, dt: number): void => { tr.apply({ type, payload, at: at + dt }, "shop"); };
  ev("OrderSentToKitchen", { order_id: order, table_id: newId(), lines: [{ line_no: 0 }] }, 0); ev("KitchenItemReady", { order_id: order, line_no: 0 }, 600);
  ev("DeliveryRequested", { delivery_id: delivery, order_id: order, own_rider: false, price: 1500, currency: C.pack().currency }, 700); ev("DeliveryAccepted", { delivery_id: delivery, partner_reference: "SBXD-SAMPLE", eta }, 760); ev("DeliveryPickedUp", { delivery_id: delivery }, 900); tr.setProgress("delivery", delivery, 0.45);
  return tr.view("order", order, "customer");
}
const TH = new TrackHere({ online: () => S.online, cloud: (id) => (id === SAMPLE.order ? sampleOrder() : null), note: (outcome) => { LOG.emit("PlaceTrackerLooked", { device_id: PH.att.deviceId, outcome }); },
  here: (what) => { const tk = PH.q.tickets.find((x) => PH.q.number(x).toUpperCase() === what); return tk ? HERE.view("queue_ticket", tk.id, "customer") : null; } });
/** Is it real? (ts/src/realhere.ts): on the device only, nothing kept. */
const RH = new RealHere();
const trackHtml = (): string => TH.html({ t, esc, icon: (id) => icon(id), chip, scanner: true, time: (iso) => clock(Date.parse(iso)) });
/** Write to the staff (ts/src/placechat.ts): no account, no files; the counter answers here, or on the person's own phone. */
const PL = new PlaceChat({ now: Date.now, id: newId, online: () => S.online, reg: CHAT as unknown as ChatRegister, emit: (type, payload, origin) => { LOG.emit(type, payload, origin, origin === "server" ? "accepted" : undefined); },
  files: () => (S.online ? `https://account.lynkomni.com/documents#${Array.from({ length: 16 }, () => "23456789ABCDEFGHJKMNPQRSTVWXYZ"[randomBelow(30)]).join("")}` : null),
  phone: () => (S.online ? `https://shop.lynkomni.com/sample.shop/chat#${Array.from({ length: 10 }, () => "23456789ABCDEFGHJKMNPQRSTVWXYZ"[randomBelow(30)]).join("")}` : null) });
/** The demo's phone sends one paper a moment after its code shows. */
function phoneSends(): void { const id = PL.id; window.setTimeout(() => { if (PL.fileCame(id)) draw(); }, 2400); }
let ANSWERS = 0;
/** The demo's cloud and counter: the message arrives, someone writes, and the answer comes back. */
function staffDemo(): void {
  const id = PL.id, sent = PL.msgs.filter((m) => m.out && m.state === "sent"); if (!sent.length) return; const from = { name: screenName(PH.att.people[1] ?? { name: "" }, PH.att.names), business: t("k_place") };
  window.setTimeout(() => { if (PL.id !== id) return; for (const m of sent) { PL.told(m.id, "accepted"); LOG.emit("MessageStateChanged", { message_id: m.id, state: "accepted" }, "server"); } PL.writing = true; draw(); }, 600);
  window.setTimeout(() => { if (PL.id !== id) return; for (const m of sent) { PL.told(m.id, "confirmed"); LOG.emit("MessageStateChanged", { message_id: m.id, state: "confirmed" }, "server"); } PL.answer(id, t(ANSWERS++ ? "pl_r2" : "pl_r1"), from); draw(); }, 2600);
}
const chatHtml = (): string => PL.html({ t, icon, chip, clock, reducedMotion: reducedMotion(), place: t("k_place") });
/** The helper (ts/src/askhere.ts): only approved answers, always an assistant. The demo's answers are samples. */
const HELP_PACK = ahSample(Object.fromEntries(Object.keys(DATA.i18n).map((l) => [l, (k: string): string => DATA.i18n[l]?.texts[k] ?? DATA.i18n["en"]?.texts[k] ?? k])));
const KPLACES: readonly [string, string, string][] = [["go:door", "product-attend", "k_attend"], ["go:visitor", "ui-user", "vp_k_visitor"], ["go:tickets", "product-queue", "k_ticket"], ["go:answer", "product-survey", "k_answer"], ["go:track", "ui-qr", "kt_title"], ["go:real", "ui-check", "rh_title"], ["go:chat", "product-chat", "pl_title"], ["go:near", "product-map", "mp_h_near"]];
const ASK = new AskHere({ pack: () => HELP_PACK, lang: () => (DATA.i18n[S.lang] ? S.lang : "en"), places: () => KPLACES.map(([a, i, w]) => ({ act: a, icon: i, label: t(w) })), note: (outcome, reason) => { LOG.emit("PlaceHelperAsked", { device_id: PH.att.deviceId, outcome, reason }); } });
const ALOUD: ReadAloud = new ReadAloud(() => draw());
const askHtml = (): string => ASK.html({ t, icon: (id) => icon(id), sample: true, tickets: true, aloud: (id) => readAloudHtml(t, esc, ALOUD, id) + readAloudNote(t, ALOUD, id), sort: (r) => menuOrder(r, W.htmlLang()) });
/** One visit at a time (ts/src/visitend.ts): asks "Are you still there?", ends a forgotten visit, and shows the welcome when nobody is here. */
let ownLang = "en";
const finished = (): boolean => (S.mode === "tickets" && PH.q.kioskDone !== null) || (S.mode === "answer" && PH.s.kiosk.done) || (S.mode === "visitor" && VISIT.kiosk.step === "done") || (S.mode === "door" && PH.att.door.step === "done");
const VE = new VisitEnd({ now: Date.now, place: () => (S.mode === "home" ? "start" : finished() ? "finished" : "visit"), busy: () => false, draw: () => draw(), end: () => { S.lang = ownLang; act("go:home"); panel(); } });
const veLook = (): VeLook => ({ t, num: (n) => new Intl.NumberFormat(C.locale()).format(n), icon: (id) => icon(id), logo: brandMark(DATA.brand.places, "customer-welcome", S.dark, "kmark"), touch: DM.touch(), still: reducedMotion(),
  cards: [["product-attend", "k_attend", "k_attend_sub"], ["ui-user", "vp_k_visitor", "vp_k_type"], ["product-queue", "k_ticket", "k_ticket_sub"], ["product-survey", "k_answer", "k_answer_sub"], ["ui-qr", "kt_title", "kt_sub"], ["ui-check", "rh_title", "rh_sub"], ["product-assist", "ah_title", "ah_sub"], ["product-chat", "pl_title", "pl_sub"]].map(([i, a, b]) => ({ icon: i!, title: t(a!), text: t(b!) })) });
/** The person's own language, for this visit only. */
const langPick = (): string => `<label class="klang"><span>${esc(t("language"))}</span><select data-klang data-own="${esc(ownLang)}">${Object.keys(DATA.i18n).map((l) => `<option value="${esc(l)}" ${S.lang === l ? "selected" : ""}>${esc(DATA.i18n[l]?.native ?? l)}</option>`).join("")}</select></label>`;
function home(): string {
  const choice = (go: string, pic: string, title: string, sub: string): string => `
    <button type="button" class="kchoice" data-act="${go}">${icon(pic)}<span><strong>${esc(title)}</strong><span>${esc(sub)}</span></span></button>`;
  return `<div class="khome" data-wait-area data-shape="tiles">${dlHead("kiosk", "home", own()) || brandMark(DATA.brand.places, "customer-welcome", S.dark, "kmark")}<h2>${esc(t("k_welcome"))}</h2><p class="sub">${esc(t("k_choose"))}</p>${langPick()}
    ${JOBS().map((j) => choice(j.go, j.icon, j.title, j.sub)).join("")}${choice("go:help", "product-support", t("kh_title"), "LynkAssist · LynkSupport")}${ideasQrHtml(t)}</div>`;
}
const bar = (title: string, tt: T = t, attrs = ""): string => `<div class="kbar"${attrs}><button type="button" class="kback" data-act="go:home" aria-label="${esc(tt("k_home"))}">${icon("ui-arrow-left")}</button><h2>${esc(title)}</h2></div>`;
function screen(): string {
  const v = VE.html(veLook()); if (v) return v;
  if (S.mode === "door") {                                                // once the person is known, the whole kiosk speaks their language
    const m = PH.att.door.ownLang ? null : PH.att.door.member, tt = m ? SPEAK.t(m.lang) : t, attrs = m ? ` lang="${esc(SPEAK.code(m.lang))}" dir="${SPEAK.dir(m.lang)}"` : "";
    return bar(tt("k_attend"), tt, attrs) + atDoor(PH.att, look(), SPEAK, true);
  }
  if (S.mode === "visitor") return bar(t("vp_k_visitor")) + vpKioskHtml(VISIT, PH.att.people, { t, icon: (id) => icon(id), boss: false, names: PH.att.names, day: (x) => new Intl.DateTimeFormat(C.locale(), { timeZone: "UTC", day: "numeric", month: "short" }).format(Date.parse(x)), time: (m) => new Intl.DateTimeFormat(C.locale(), { timeZone: "UTC", hour: "2-digit", minute: "2-digit" }).format(m * 60_000) });
  if (S.mode === "tickets") return bar(t("k_ticket")) + quKioskView(PH.q, quLook());
  if (S.mode === "answer") return bar(t("k_answer")) + svKioskView(PH.s, svLook());
  if (S.mode === "provider") return `${bar(t("k_pay"))}<div class="of-phone">${staffAskHtml()}${pvView().html()}</div>`;
  if (S.mode === "bet") return `${bar(t("bf_prepare"))}<div class="of-phone">${staffAskHtml()}${bfView().html()}</div>`;
  if (S.mode === "badge") return `${bar(t("kg_title"))}<div class="of-phone">${BADGE.html()}</div>`;
  if (S.mode === "check") return `${bar(t("of_page_ck_scan"))}<div class="of-phone">${CHECK.html()}</div>`;
  if (S.mode === "track") return bar(t("kt_title")) + trackHtml();
  if (S.mode === "real") return bar(t("rh_title")) + RH.html({ t, esc, icon: (id) => icon(id), scanner: true });
  if (S.mode === "ask") return bar(t("ah_title")) + askHtml();
  if (S.mode === "chat") return bar(t("pl_title")) + chatHtml();
  if (S.mode === "near") return bar(t("mp_h_near")) + nearHtml();
  if (S.mode === "help") return bar(t("kh_title")) + HELP.html();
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
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (S.mode === "door" ? { id: "door", path: "/attendance/door" } : { id: S.mode, path: "/queue/kiosk", step: S.mode === "home" ? undefined : S.mode }),
    state: S, keys: ["mode"], draw: () => draw(), device: "tablet" });
}
function draw(): void { drawScreen(); turnNow(); KW.after($("#screen")); if (S.mode === "provider") wireFields($("#screen"), pvFields()); if (S.mode !== "check") CAM.off(); if (S.mode === "help") { wireNotices($("#screen")); if (HELP.msgs.length > 1) chatToEnd($("#screen")); } if (S.mode === "home") TRAIL?.clear("visit_end"); else TRAIL?.seen(); }
function drawScreen(): void {
  const el = $("#screen"), typing = document.activeElement?.id === "chIn"; DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = screen(); dressDevice(el, "kiosk", S.mode, own(), S.dark ? "dark" : "light"); if (VE.state === "ask") el.querySelector<HTMLElement>('[data-act="ve:go"]')?.focus({ preventScroll: true }); if (S.mode === "chat") { chatToEnd(el); if (typing) { const box = el.querySelector<HTMLInputElement>("#chIn"); box?.focus({ preventScroll: true }); box?.setSelectionRange(box.value.length, box.value.length); } }
  $("#hint").innerHTML = S.mode === "door" ? doorSamples(PH.att, t).map((x) => esc(x)).join("<br>") : S.mode === "visitor" ? VISIT.visits.map((v) => esc(`${v.name}: ${v.code}`)).join("<br>")  : S.mode === "track" ? `${esc(t("ah_sample"))}: <bdi dir="ltr">${esc(SAMPLE.order)}</bdi>` : "";
  $("#cam").setAttribute("aria-label", t("k_camera")); $("#reader").setAttribute("aria-label", t("k_reader"));
  const paper = $("#paper"), tk = S.mode === "tickets" ? PH.q.tk(PH.q.kioskDone) : undefined;
  const slip = S.mode === "provider" ? pvView().slip() : S.mode === "bet" ? bfView().slip() : null;                                  // the code comes out of the slot once the provider has delivered
  paper.hidden = !tk && !slip; paper.innerHTML = tk ? quPaper(PH.q, tk, { ...quLook(), paper: true }) : slip ? `<strong>${esc(slip[0]!)}</strong>${slip.slice(1).map((x) => `<div>${esc(x)}</div>`).join("")}` : "";
}
function act(a: string): void {
  if (VE.act(a)) return;
  if (a.startsWith("ra:")) { ALOUD.press(a.slice(3), ASK.spoken(), W.htmlLang()); return; } ALOUD.stop(); if (ASK.act(a) || TH.act(a)) { draw(); return; }
  if (RH.act(a)) { draw(); return; }
  if (PL.act(a, t)) { staffDemo(); if (a === "pl:file" && PL.sendTo) phoneSends(); draw(); return; }
  if (vpAct(a, VISIT, { id: "", boss: false })) { draw(); return; }
  if (a.startsWith("at:")) PH.att.act(a, { online: S.online, partner: !S.realUser });
  else if (a.startsWith("qu:")) PH.q.act(a, { online: S.online, partner: !S.realUser, pairCode, redraw: draw });
  else if (a.startsWith("sv:")) PH.s.act(a, { online: S.online, partner: !S.realUser, redraw: draw });
  else if (a === "go:answer") { S.mode = "answer"; PH.s.restartKiosk(); }
  else if (a === "go:tickets") { S.mode = "tickets"; PH.q.kioskDone = null; PH.q.refused = ""; }
  else if (a === "go:visitor") { S.mode = "visitor"; visitSample(); VISIT.kiosk = LiveVisits.fresh(); }
  else if (a === "go:door") { S.mode = "door"; PH.att.doorReset(); }
  else if (a.startsWith("ck:scan:")) CHECK.act(a.slice(8));
  else if (a.startsWith("bg:")) BADGE.act(a.slice(3));
  else if (a === "go:badge") { S.mode = "badge"; BADGE.reset(); }
  else if (a === "go:check") { S.mode = "check"; CHECK.reset(); }
  else if (a.startsWith("es:")) pvView().doAct(a);
  else if (a === "go:provider") { S.mode = "provider"; pvReset(); }
  else if (a.startsWith("bf:")) { bfView().doAct(a); if (bfView().page === "wait") bfStaff(); }
  else if (a === "go:bet") { S.mode = "bet"; bfReset(); bfStaff(); }
  else if (a === "go:track") { S.mode = "track"; TH.clear(); }
  else if (a === "go:real") { S.mode = "real"; RH.clear(); }
  else if (a === "go:ask") { S.mode = "ask"; ASK.clear(); }
  else if (a === "go:chat") S.mode = "chat";
  else if (a === "go:near") { S.mode = "near"; need = "clinic"; } else if (a.startsWith("near:")) need = a.slice(5) as MfNeed;
  else if (a.startsWith("kh:")) { const go = HELP.act(a.slice(3)); if (go) { act(go === "home" ? "go:home" : go); return; } }
  else if (a === "hc:ask") staffAsk();
  else if (a === "go:help") { S.mode = "help"; HELP_SHUT = false; HELP.start(); }
  else if (a === "go:home") { S.mode = "home"; if (CALLED) { STAFF_CALL.gone(CALLED, t("pl_left")); CALLED = ""; } HELP.clear(); S.lang = ownLang; ASK.clear(); TH.clear(); RH.clear(); PL.clear(); ANSWERS = 0; PH.att.doorReset(); PH.s.restartKiosk(); PH.q.kioskDone = null; PH.q.refused = ""; need = "clinic"; VISIT.kiosk = LiveVisits.fresh(); CHECK.reset(); BADGE.reset(); pvReset(); bfReset(); }
  draw();
}
function panel(): void {
  const box = (id: string, on: boolean, label: string): string => `<label><input type="checkbox" data-kctl="${id}" ${on ? "checked" : ""}> <span>${esc(label)}</span></label>`;
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + `<div class="ctl-extra"><label><input type="checkbox" data-kctl="own" ${OWN ? "checked" : ""}> <span>${esc(t("bd_title"))}</span></label>${box("face", PH.att.readers.face, t("k_camera"))}${box("finger", PH.att.readers.finger, t("k_reader"))}</div>` + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  const eric = PH.members.find((m) => m.set === "idcn"), aline = PH.members.find((m) => m.set === "finger_idcn");
  const typePin = (pin: string): void => { S.mode = "door"; PH.att.doorReset(); PH.att.doorDir("in"); for (const d of pin) PH.att.doorDigit(d); };
  stateButtons($("#stateButtons"), ["home", "own-look", "own-ticket", "visitor", "visitor-paper", "visitor-id", "visitor-welcome", "visitor-waits", "visitor-ask", "door", "door-finger", "door-idcn", "door-done", "door-initials", "tickets", "ticket-taken", "answer", "answer-done", "check", "check-answer", "badge", "badge-number", "badge-yes", "provider", "provider-details", "staff-called", "staff-coming", "home-bet", "bet", "bet-games", "bet-code", "bet-pause", "near", "help", "help-found", "help-card", "help-finding", "help-person", "help-passed", "help-left", "help-closed", "ask", "ask-answer", "ask-which", "ask-place", "ask-person", "track", "track-found", "chat", "chat-answer", "chat-phone", "chat-file", "real", "real-passed", "real-fake", "real-none", "track-none", "track-phone", "welcome-screen", "still-there"], (k) => {
    VE.state = "live"; if (k === "welcome-screen" || k === "still-there") { S.mode = k === "still-there" ? "tickets" : "home"; VE.show(k === "still-there" ? "ask" : "welcome"); draw(); return; }
    for (const m of PH.members) if (m.state === "in") m.state = "out";            // each state starts from an empty building
    PH.q.kioskDone = null;
    if (k.startsWith("visitor")) {
      VISIT.visits = []; VISIT.list = []; act("go:visitor"); const v = VISIT.visits[k === "visitor-waits" ? 1 : 0]; if (k === "visitor" || !v) return;
      VISIT.enter(k === "visitor-ask" ? "" : v.code); if (k !== "visitor-paper" && k !== "visitor-ask") { VISIT.kiosk.agree = true; VISIT.kiosk.sign = v.name; VISIT.sign(); } if (k === "visitor-welcome" || k === "visitor-waits") VISIT.arrive("official"); draw(); return;
    } BF_SHOP = /bet/.test(k);                          // only a betting shop's own kiosk offers it
    OWN = k.startsWith("own-"); if (k === "own-ticket") { S.mode = "tickets"; act("qu:kiosk:SRV"); return; }
    if (k === "home" || k === "home-bet" || k === "own-look") S.mode = "home";
    else if (k === "near") S.mode = "near";
    else if (k.startsWith("bet")) { act("go:bet"); if (k !== "bet") { const v = bfView(); v.staffOpened(); if (k === "bet-pause") v.k.waited(1800); else { v.doAct("bf:pick:g1:home"); v.doAct("bf:pick:g2:away"); if (k === "bet-code") v.doAct("bf:make"); } } draw(); return; }
    else if (k.startsWith("help")) {
      act("go:help"); const say = (x: string): void => { HELP.draft = x; HELP.send(); };
      if (k === "help-found") say(t("k_ticket")); if (k === "help-card") say("4242 4242 4242 4242");
      if (["help-finding", "help-person", "help-passed", "help-left", "help-closed"].includes(k)) {
        say(t("kh_hint")); HELP_SHUT = k === "help-closed"; HELP.person();
        if (!["help-finding", "help-closed"].includes(k)) { helpOff(); HELP.heard({ joined: "Ama" }); HELP.heard({ said: t("kh_x_person", { name: "Ama" }) }); }
        if (k === "help-closed") { helpOff(); helpShut(); }
        if (k === "help-passed") HELP.heard({ passed: { from: "Ama", to: "Daniel", team: t("kh_x_team") } }); if (k === "help-left") HELP.heard({ left: true });
      }
      draw(); return;
    }
    else if (k.startsWith("staff-")) { act("go:provider"); staffAsk(k === "staff-coming"); draw(); return; }
    else if (k.startsWith("provider")) { act("go:provider"); if (k === "provider-details") { act("es:service:power_token"); act("es:provider:sp"); } return; }
    else if (k.startsWith("badge")) { act("go:badge"); if (k !== "badge") act("bg:try"); if (k === "badge-yes") act("bg:try"); return; }
    else if (k === "check" || k === "check-answer") { act("go:check"); if (k === "check-answer") act("ck:scan:try:real"); return; }
    else if (k.startsWith("real")) { S.mode = "real"; RH.clear(); if (k === "real-passed") RH.look("https://lynkomni.com/pricing"); else if (k === "real-fake") RH.look("lynkomn1.com/pay"); else if (k === "real-none") RH.look(t("k_welcome")); }
    else if (k.startsWith("track")) { S.mode = "track"; TH.clear(); if (k === "track-found") TH.look(SAMPLE.order); else if (k === "track-none") TH.look(publicId("ORD")); else if (k === "track-phone") TH.look(SAMPLE.pay); }
    else if (k.startsWith("ask")) { S.mode = "ask"; ASK.clear(); if (k === "ask-answer") ASK.act("ah:card:s2"); else if (k === "ask-place") ASK.ask(t("k_ticket")); else if (k === "ask-person") ASK.act("ah:no"); else if (k === "ask-which") ASK.state = { on: "which", cards: ["s1", "s4"] }; }
    else if (k.startsWith("chat")) {
      S.mode = "chat"; PL.clear(); if (k === "chat-file") { PL.act("pl:file", t); PL.fileCame(PL.id); draw(); return; } if (k === "chat") { draw(); return; } PL.draft = t("pl_sample"); PL.send(t); const m = PL.msgs[0]; if (m && PL.tick() || m?.state === "sent") PL.told(m!.id, "confirmed");
      PL.answer(PL.id, t("pl_r1"), { name: screenName(PH.att.people[1] ?? { name: "" }, PH.att.names), business: t("k_place") }); if (k === "chat-phone") PL.act("pl:phone", t);
    }
    else if (k === "tickets") S.mode = "tickets";
    else if (k === "ticket-taken") { S.mode = "tickets"; act("qu:kiosk:SRV"); return; }
    else if (k === "answer") { S.mode = "answer"; PH.s.restartKiosk(); }
    else if (k === "answer-done") { S.mode = "answer"; PH.s.restartKiosk(); act("sv:k:5"); act("sv:knext"); act("sv:k:ppl_sv_c_under5:c"); act("sv:knext"); act("sv:k:yes:c"); act("sv:knext"); return; }
    else if (k === "door") { S.mode = "door"; PH.att.doorReset(); }
    else if (k === "door-finger" && aline) { PH.att.readers.finger = true; typePin(aline.pin); }
    else if (eric) { typePin(eric.pin); PH.att.names = k === "door-initials" ? "initials" : "display"; if (k === "door-done" || k === "door-initials") { for (const d of eric.idcn) PH.att.doorDigit(d); PH.att.pickChecker(aline?.name ?? ""); PH.att.doorIdcn(); } }
    draw();
  });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  panel(); draw();
  // every real touch, key or scan keeps the visit alive; the one that wakes the welcome does nothing else
  for (const k of ["pointerdown", "keydown"] as const) document.addEventListener(k, (e) => { if (!e.isTrusted || (e.target as HTMLElement).closest?.("#panel, #stateButtons")) return; if (VE.touch()) { WOKE = Date.now(); if (k === "keydown") { e.preventDefault(); e.stopImmediatePropagation(); } } }, true);
  document.addEventListener("click", (e) => { if (e.isTrusted && Date.now() - WOKE < 700 && (e.target as HTMLElement).closest("#screen")) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  $("#screen").addEventListener("input", (e) => { const el = e.target as HTMLTextAreaElement; if (el.dataset["in"] === "chat") { HELP.draft = el.value; return; } if ((el.dataset["in"] ?? "").startsWith("bf:")) { bfView().input(el.dataset["in"]!, el.value); return; } if ((el.dataset["in"] ?? "").startsWith("es:")) { pvView().input(el.dataset["in"]!, el.value); return; } if ((el.dataset["in"] ?? "").startsWith("sv:")) PH.s.input(el.dataset["in"]!, el.value); else if ((el.dataset["in"] ?? "").startsWith("bg:")) BADGE.input(el.dataset["in"]!.slice(3), el.value); else if ((el.dataset["in"] ?? "").startsWith("ck:scan:")) CHECK.input(el.dataset["in"]!.slice(8), el.value); else if (S.mode === "chat") PL.input(el.dataset["in"] ?? "", el.value); else if (!ASK.input(el.dataset["in"] ?? "", el.value) && !TH.input(el.dataset["in"] ?? "", el.value) && !RH.input(el.dataset["in"] ?? "", el.value)) vpInput(el.dataset["in"] ?? "", el.value, VISIT); });
  $("#screen").addEventListener("change", (e) => { const el = e.target as HTMLSelectElement; if (el.dataset["klang"] !== undefined) { S.lang = el.value; draw(); return; } if (el.dataset["act"] === "ppl:checker") { PH.pickChecker(el.value); draw(); } });
  $("#cam").addEventListener("click", () => { if (S.mode === "real") { RH.look("lynkomn1.com/pay"); draw(); return; } if (S.mode === "track") { TH.look("https://shop.lynkomni.com/track/" + SAMPLE.order); draw(); return; } if (PH.door.out?.means === "face") act(PH.att.readers.face ? "at:readerok" : "at:readerbroken"); });
  $("#reader").addEventListener("click", () => { if (PH.door.out?.means === "finger") act(PH.att.readers.finger ? "at:readerok" : "at:readerbroken"); });
  $("#panel").addEventListener("change", (e) => {
    const el = e.target as HTMLInputElement & HTMLSelectElement;
    if (el.dataset["kctl"] === "face" || el.dataset["kctl"] === "finger") { PH.att.readers[el.dataset["kctl"] as "face" | "finger"] = el.checked; draw(); return; }
    if (el.dataset["kctl"] === "own") { OWN = el.checked; draw(); return; }
    if (DEV.change(el)) return;
    if (panelChange(el, S, DATA)) { ownLang = S.lang; panel(); } draw();
  });
  document.addEventListener("keydown", (e) => {
    if (DEV.key(e)) return;
    if (S.mode === "help" && e.key === "Enter" && (e.target as HTMLElement).id === "chIn") { act("kh:send"); e.preventDefault(); return; }
    if (e.key === "Enter" && ["ah-q", "th-n", "chIn"].includes((e.target as HTMLElement).id)) { const id = (e.target as HTMLElement).id; act(id === "ah-q" ? "ah:ask" : id === "chIn" ? "pl:send" : "th:go"); e.preventDefault(); return; }
    if ((e.target as HTMLElement).closest("input,select,textarea")) return;
    if (S.mode === "visitor" && VISIT.kiosk.step === "code" && (/^\d$/.test(e.key) || e.key === "Backspace")) { act(e.key === "Backspace" ? "vp:back" : `vp:d:${e.key}`); e.preventDefault(); return; }
    if (S.mode !== "door") return;
    if (/^\d$/.test(e.key)) { act(`at:digit:${e.key}`); e.preventDefault(); }
    else if (e.key === "Backspace") { act("at:doorback"); e.preventDefault(); }
    else if (e.key === "Enter" && !(e.target as HTMLElement).closest("button")) { act(PH.door.step === "done" ? "at:doornext" : "at:idcn"); e.preventDefault(); }
  });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (S.online && PL.tick()) { staffDemo(); if (S.mode === "chat" && document.activeElement?.id !== "chIn") draw(); } VE.tick(); }, 400);
  REFIT = fitRig($("#rig"), 420); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
