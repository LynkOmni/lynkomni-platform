/** LynkStation on the units of a station that run apps (build section 9; STATION UPDATE, master blueprint 88.4, 88.5 and 88.7; emulators
 *  station.pay_at_pump, station.charger and station.wash): one screen, one job, chosen when the unit is set up. A pump and a charge start
 *  only when the provider has confirmed, and only what was used is paid. A wash starts with a code, also without the internet. A unit
 *  without an app screen is driven through LynkDriver instead. The real engines are ts/src/stationlive.ts, stationfleet.ts,
 *  stationcharge.ts and stationwash.ts. Sample data only. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, plain, reducedMotion, stateButtons } from "../../../ts/src/emulator.js";
import { turnDevice } from "../../../ts/src/turn.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import type { UserState } from "../../../ts/src/pos.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { VisitEnd } from "../../../ts/src/visitend.js";
import { brandMark } from "../../../ts/src/brand.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { plainDigits } from "../../../ts/src/freetools.js";
import { ReadAloud, readAloudHtml, readAloudNote } from "../../../ts/src/readaloud.js";
import { LiveStation } from "../../../ts/src/stationlive.js";
import type { FuRes, FuSetup } from "../../../ts/src/stationlive.js";
import { fuRead } from "../../../ts/src/station.js";
import type { FuGrade } from "../../../ts/src/station.js";
import { FuFleet, fuPinCode } from "../../../ts/src/stationfleet.js";
import { FuOutside } from "../../../ts/src/stationoutside.js";
import { FuChargers } from "../../../ts/src/stationcharge.js";
import { FuWash } from "../../../ts/src/stationwash.js";
import { FV_GRADE, FV_WHY, fvPer, fvQty } from "../../../ts/src/stationview.js";
import type { FvCtx } from "../../../ts/src/stationview.js";

declare const DATA: Build;
type Job = "pump" | "charger" | "wash";
type Step = "home" | "much" | "fleet" | "other" | "card" | "go" | "code" | "buy" | "run" | "done";
const S: PanelState & { step: Step; job: Job; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", step: "home", job: "pump", ticks: 0 };
/** This visit only: cleared when the person ends it or walks away. */
const V = { speak: "", msg: "", how: "", help: false, grade: "petrol" as FuGrade, money: 0, pin: "", km: "", code: "", prog: "", wait: "" as "" | "fill" | "hold" | "pay" | "wash" | "other" | "net", ref: "", at: 0, fill: "", fleet: false, charge: "", what: "", paid: 0, back: 0 };
const W = new Words(DATA.i18n, () => V.speak || S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => V.speak || S.lang);
const $ = <E extends HTMLElement>(sel: string): E => document.querySelector(sel) as E;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });

// ---- the real engines, with a sample station
const now = (): number => Math.floor(Date.now() / 1000), FUELS = ["petrol", "diesel"] as const, FLEET = { card: "F1", pin: "2468" }, WASH_CODE = "40718265";
const decimals = (): number => { try { return new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
const num = (n: number, places: number): string => new Intl.NumberFormat(C.locale(), { minimumFractionDigits: places === 3 ? 2 : 0, maximumFractionDigits: places }).format(n / 10 ** places);
const price = (n: number): string => { const d = decimals(); try { return new Intl.NumberFormat(C.locale(), { style: "currency", currency: C.pack().currency, minimumFractionDigits: d, maximumFractionDigits: d + 3 }).format(n / 1000 / 10 ** d); } catch { return String(n / 1000 / 10 ** d); } };
const money = (n: number): string => C.money(n), X: FvCtx = { t, icon: (id) => icon(id), money, price, num };
const unitMinor = (): number => (decimals() === 0 ? 1000 : 100 * 10 ** (decimals() - 2));
let P = null as unknown as LiveStation, FL = null as unknown as FuFleet, EV = null as unknown as FuChargers, WA = null as unknown as FuWash, OUT = null as unknown as FuOutside, NO = 0, WH = 0;
function seed(): void {
  const u = unitMinor(), setup: FuSetup = { id: "S1", unit: "litre", currency: C.pack().currency, cash_step: 1, digits: 9, offset: 0, regulated: false, no_discount: false, pumps: [{ id: "P1", mode: "card", nozzles: FUELS.map((grade, i) => ({ id: `P1-${i + 1}`, grade, tank: `T${i + 1}`, meter: 0 })) }], prices: { petrol: 1849 * u, diesel: 1729 * u }, people: [{ id: "m1", role: "manager" }] };
  P = new LiveStation(setup, "unit", now); NO = 0; WH = 0;
  FL = new FuFleet(P, [{ id: FLEET.card, customer: "c1", vehicle: "v1", pin: fuPinCode(FLEET.card, FLEET.pin), offline: null, state: "on", grades: null, stations: null, days: null, from_min: null, to_min: null, fill: 90_000, day: 200_000, month: null, fuel: ["diesel"], tank: 80_000 }]);
  EV = new FuChargers(P, [{ id: "E1", most: 50_000 }], 100_000, { bands: [{ from_min: 0, to_min: 0, kwh: 420 * u }], minute: 0, start: 0, idle_minute: 0, idle_free_s: 900 });
  OUT = new FuOutside(P, EV, () => S.online);
  WA = new FuWash(P, [{ id: "quick", name: "fu_u_quick", price: 8 * u, minutes: 5 }, { id: "full", name: "fu_u_full", price: 15 * u, minutes: 9 }], ["B1"]); WA.sell(WASH_CODE, "quick", "m1");
}
const R = new ReadAloud(() => draw());
function clear(): void { R.stop(); Object.assign(V, { speak: "", msg: "", how: "", help: false, grade: "petrol", money: 0, pin: "", km: "", code: "", prog: "", wait: "", ref: "", at: 0, fill: "", fleet: false, charge: "", what: "", paid: 0, back: 0 }); }

// ---- the screens
const bar = (title: string): string => `<div class="kbar"><button type="button" class="kback" data-act="back" aria-label="${esc(t("back"))}">${icon("ui-arrow-left")}</button><h2>${esc(title)}</h2></div>`;
/** Help is on every screen; without the internet the call is shown as waiting, never as made. */
const help = (): string => (V.help ? (S.online ? noticeHtml(t, { level: "info", text: t("ga_k_help_sent") }) : `<p class="kwait" role="status">${icon("ui-phone")}<span>${esc(t("ga_k_help"))}</span>${chip("queued")}</p>`) : `<div class="krow"><button type="button" class="ghost khelp" data-act="help">${icon("ui-phone")}${esc(t("ga_k_help"))}</button>${readAloudHtml(t, esc, R, "screen")}</div>`) + (V.help ? `<div class="krow">${readAloudHtml(t, esc, R, "screen")}</div>` : "") + readAloudNote(t, R, "screen");
const offline = (): string => (S.online ? "" : noticeHtml(t, { level: "info", text: t("fu_y_offline") }));
const choice = (a: string, i: string, title: string, sub = "", off = false): string => `<button type="button" class="kchoice" data-act="${a}"${off ? " disabled" : ""}>${icon(i)}<span><strong>${esc(title)}</strong>${sub ? `<span>${esc(sub)}</span>` : ""}</span></button>`;
const says = (field = ""): string => (V.msg ? noticeHtml(t, { level: "error", text: V.msg, how: V.how, ...(field ? { field } : {}) }) : "");
/** The person picks their language for this visit; one button brings the kiosk's own back. */
function speak(): string {
  if (V.speak && V.speak !== S.lang && !S.lang.startsWith("xx")) { const own = DATA.i18n[S.lang]!; return `<p class="klang" role="status"><span>${esc(t("ppl_at_lang_on", { lang: DATA.i18n[V.speak]!.native }))}</span><button type="button" class="ghost" data-act="own" lang="${esc(S.lang)}" dir="${own.dir}">${esc((own.texts["ppl_at_lang_back"] ?? "").replace("{lang}", own.native))}</button></p>`; }
  return `<label class="field" for="kLang"><span>${esc(t("language"))}</span><select id="kLang" data-lang-pick data-own-from="languages" data-own-word="mo_your_languages">${Object.entries(DATA.i18n).map(([c, p]) => `<option value="${esc(c)}" lang="${esc(c)}" dir="${p.dir}"${c === S.lang ? " selected" : ""}>${esc(p.native)}</option>`).join("")}</select></label>`;
}
const ways = (kind: string): string => ([["card", "method_card", "ui-pay-card"], ["mobile_money", "method_mobile_money", "ui-pay-mobile-money"]] as const).filter(([m]) => C.methodOk(m, S.realUser)).map(([w, k, i]) => choice(`pay:${kind}:${w}`, i, t(k))).join("");
const facts = (rows: readonly [string, string][]): string => `<dl class="kfacts">${rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd><bdi>${esc(b)}</bdi></dd></div>`).join("")}</dl>`;
const head = (title: string): string => `${brandMark(DATA.brand.places, "customer-welcome", S.dark, "kmark")}<h2>${esc(title)}</h2>`;
const kept = () => EV.holds.find((h) => h.point === "E1" && h.from <= now() && now() < h.until && h.who !== "unit");
function home(): string {
  const foot = V.help ? "" : speak();
  if (S.job === "pump") return `<div class="khome" data-wait-area data-shape="tiles">${head(t("fu_pump", { n: 1 }))}${facts(FUELS.map((g) => [t(FV_GRADE[g]!), fvPer(X, P.live[g]!, "litre")]))}${P.now_["P1"]!.state === "stopped" ? noticeHtml(t, { level: "warning", text: t("fu_w_stopped"), how: t("fd_wait_retry") }) : `${says()}${offline()}${S.online ? choice("go:much", "ui-pay-card", t("fu_y_pay_here"), t("fu_y_only")) : ""}${choice("go:fleet", "ui-user", t("fu_u_fleet"), t("fu_u_account"))}${S.online ? choice("go:other", "ui-pay-card", t("fu_u_other"), t("fu_u_account")) : ""}`}${foot}</div>`;
  if (S.job === "charger") { const k = kept(); return `<div class="khome" data-wait-area data-shape="tiles">${head(t("fu_charger", { n: 1 }))}${facts([[t("fu_charge"), fvPer(X, EV.plan.bands[0]!.kwh, "kwh")]])}${k ? noticeHtml(t, { level: "info", text: t("fu_u_kept", { time: C.clock(k.until * 1000) }) }) : `${says()}${S.online ? `<p>${esc(t("fu_u_hold"))}</p>${ways("hold")}${choice("net", "ui-user", t("fu_u_network"), t("fu_u_net_pays"))}` : offline()}`}${foot}</div>`; }
  const b = WA.bay("B1")!; return `<div class="khome" data-wait-area data-shape="tiles">${head(t("fu_i_wash"))}${b.state === "broken" ? (V.msg ? noticeHtml(t, { level: "warning", text: V.msg, how: V.how }) : noticeHtml(t, { level: "warning", text: t("fu_u_closed"), how: t("fd_wait_retry") })) : `${says()}${choice("go:code", "ui-qr", t("fu_u_have_code"))}${S.online ? choice("go:buy", "ui-pay-card", t("fu_u_buy")) : offline()}`}${foot}</div>`;
}
const uPick = (act_: string, name: string, on: boolean): string => `<button type="button" class="ghost" data-act="${act_}" aria-pressed="${on}">${esc(name)}</button>`;
const grades = (): string => `<h3>${esc(t("fu_which_fuel"))}</h3><div class="kamounts">${FUELS.map((g) => uPick(`grade:${g}`, t(FV_GRADE[g]!), V.grade === g)).join("")}</div>`;
function much(): string { const u = unitMinor(); return `${bar(t("fu_y_pay_here"))}${says()}${grades()}<h3>${esc(t("fu_y_up_to"))}</h3><div class="kamounts">${[20, 50, 100, 150].map((n) => uPick(`money:${n * u}`, money(n * u), V.money === n * u)).join("")}</div><p class="sub">${esc(t("fu_y_only"))}</p>${V.money ? `<h3>${esc(t("fu_y_pay_way"))}</h3>${ways("fill")}` : ""}`; }
function fleet(): string { return `${bar(t("fu_u_fleet"))}${says("kPin")}${grades()}<label class="field" for="kPin"><span>${esc(t("fu_u_pin"))}</span><input id="kPin" type="password" data-field="pin" data-sensitive value="${esc(V.pin)}" inputmode="numeric" autocomplete="off" maxlength="8" dir="ltr"></label><label class="field" for="kKm"><span>${esc(t("fu_u_km"))}</span><input id="kKm" data-field="km" value="${esc(V.km)}" placeholder="${esc(num(48_210, 0))}" inputmode="numeric" autocomplete="off" dir="ltr"></label><button type="button" class="primary" data-act="fleet">${esc(t("next"))}</button>`; }
function other(): string { return `${bar(t("fu_u_other"))}${says()}${grades()}<p class="sub">${esc(t("fu_u_account"))}</p><button type="button" class="primary" data-act="other">${esc(t("next"))}</button>`; }
function codeHtml(): string { return `${bar(t("fu_u_have_code"))}${says("kCode")}<label class="field" for="kCode"><span>${esc(t("fu_u_code"))}</span><input id="kCode" data-field="code" value="${esc(V.code)}" data-sensitive inputmode="numeric" autocomplete="off" maxlength="12" dir="ltr"></label><button type="button" class="primary" data-act="code">${esc(t("next"))}</button>`; }
function buy(): string { return `${bar(t("fu_u_buy"))}${says()}<div class="kamounts">${WA.programmes.map((p) => uPick(`prog:${p.id}`, `${t(p.name)} · ${money(p.price)}`, V.prog === p.id)).join("")}</div>${V.prog ? `<h3>${esc(t("fu_y_pay_way"))}</h3>${ways("wash")}` : ""}`; }
function card(): string { if (V.wait === "other" || V.wait === "net") return `<div class="khome">${icon("ui-pay-card", "ic kbig")}<h2>${esc(t("ga_k_tap"))}</h2><p>${esc(t("fu_u_asking"))}</p><p>${chip("sent")}</p></div>`; const due = V.wait === "fill" ? V.money : V.wait === "wash" ? WA.programme(V.prog)?.price ?? 0 : V.wait === "pay" ? V.paid : 0; return `<div class="khome">${icon("ui-pay-card", "ic kbig")}<h2>${esc(due ? t(V.wait === "fill" ? "fu_prepay_ok" : "fu_y_to_pay", { amount: money(due) }) : t("fu_u_hold"))}</h2><p>${esc(t("ga_k_tap"))}</p><p>${chip("sent")}</p></div>`; }
function run(): string {
  if (S.job === "pump") { const p = P.now_["P1"]!; return `<div class="khome" aria-live="polite">${icon("ui-check", "ic kbig")}<h2>${esc(t(p.state === "filling" ? "fu_s_filling" : "fu_y_go"))}</h2>${p.state === "filling" ? `<p class="krun"><bdi>${esc(fvQty(X, p.qty, "litre"))}</bdi></p>${V.fleet ? "" : `<p><bdi>${esc(money(P.running("P1")))}</bdi></p>`}` : `<p>${esc(t(FV_GRADE[V.grade]!))}</p>`}${V.fleet ? `<p>${esc(t("fu_u_account"))}</p>` : ""}</div>`; }
  if (S.job === "charger") { const c = EV.list.find((x) => x.id === V.charge)!; return `<div class="khome" aria-live="polite">${icon("ui-check", "ic kbig")}<h2>${esc(t("fu_s_charging"))}</h2><p class="krun"><bdi>${esc(fvQty(X, EV.given(c), "kwh"))}</bdi></p><p>${esc(fvPer(X, EV.plan.bands[0]!.kwh, "kwh"))}</p>${V.fleet ? `<p>${esc(t("fu_u_net_pays"))}</p>` : ""}<button type="button" class="primary" data-act="stopcharge">${esc(t("fu_y_stop"))}</button></div>`; }
  const b = WA.bay("B1")!; return `<div class="khome" aria-live="polite">${icon("ui-check", "ic kbig")}<h2>${esc(t(b.state === "washing" ? "fu_u_running" : "fu_u_drive"))}</h2>${b.state === "washing" ? `<p class="krun">${esc(t("fu_u_left", { n: num(WA.left("B1"), 0) }))}</p>` : ""}</div>`;
}
function done(): string { return `<div class="khome"><span class="bigcheck">${icon("ui-check")}</span><h2>${esc(t("thanks"))}</h2><p><strong>${esc(V.what)}</strong></p>${V.back ? `<p>${esc(t("fu_y_back", { amount: money(V.back) }))}</p>` : ""}${S.job === "wash" ? `<p>${esc(t("fu_u_out"))}</p>` : ""}<button type="button" class="primary" data-act="end">${esc(t("done"))}</button></div>`; }
const VIEWS: Record<Step, () => string> = { home, much, fleet, other, card, go: run, code: codeHtml, buy, run, done };
const screen = (): string => { if (S.step === "card" && !V.wait || S.step === "run" && S.job === "charger" && !V.charge || S.step === "done" && !V.what) S.step = "home"; return VIEWS[S.step](); };
/** Touch or buttons only (DEVICE 48.17.14): an outdoor unit with keys works with arrows, OK and Back alone. */
const DM = new DeviceMode(DEVICES, "self-order-kiosk");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => { act("back"); }, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "station.pay_at_pump", "Station unit", { short_side: 720, touch: true, speaker: true, device_print: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
const KW = wireKit(KIT, { t, icon: (id, cls) => icon(id, cls), online: () => S.online, redraw: () => draw() });
let REFIT: (() => void) | undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".kiosk"), screens: [$("#screen")], turn: S.turn, width: 420, sidewaysWidth: 680, shape: { width: 1080, height: 1920, device: "self-order-kiosk" } }, REFIT);
/** One visit at a time (ts/src/visitend.ts). A pump that fills, a charge and a wash end by themselves, never by the clock. */
let WOKE = 0;
const VE = new VisitEnd({ now: Date.now, place: () => (S.step === "done" ? "finished" : S.step === "home" && !V.speak && !V.help ? "start" : "visit"), busy: () => S.step === "card" || S.step === "run", draw: () => draw(), end: () => act("end") });
const visitHtml = (): string => VE.html({ t, num: (n) => new Intl.NumberFormat(C.locale()).format(n), icon: (id) => icon(id), logo: brandMark(DATA.brand.places, "customer-welcome", S.dark, "kmark"), touch: DM.touch(), still: reducedMotion(), cards: [] });
/** Back and Forward (NAVIGATION UPDATE 102): one visit; the start and the end of a visit clear the trail, a payment or a running machine holds it. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void { TRAIL = deviceTrail(HISTORY_RULES, { where: () => ({ id: S.step, path: "/station/unit", step: S.step === "home" ? undefined : S.step }), state: S, keys: ["step"], draw: () => draw(), device: "tablet", scroll: () => $("#screen").querySelector<HTMLElement>(".kbody"), hold: () => S.step === "card" || S.step === "run" }); }
function draw(): void { drawScreen(); turnNow(); KW.after($("#screen")); wireNotices($("#screen")); if (S.step === "home" || S.step === "done") TRAIL?.clear("visit_end"); else TRAIL?.seen(); }
function drawScreen(): void {
  const el = $("#screen"); DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); const v = visitHtml(), body = v || screen(); el.innerHTML = `<div class="kbody">${body}</div><div class="kfoot">${help()}</div>`; if (v && VE.state === "ask") el.querySelector<HTMLElement>('[data-act="ve:go"]')?.focus({ preventScroll: true });
  $("#reader").setAttribute("aria-label", t("method_card"));
  const h = $("#hint"), b = WA.bay("B1")!.state, p = P.now_["P1"]!, play = (a: string, w: string, off: boolean): string => `<button type="button" data-act="play:${a}"${off ? " disabled" : ""}>${esc(t(w))}</button>`; applyRoot(h, W);
  h.innerHTML = `<span>${esc(t("fu_play"))}</span><span class="notes">${S.job === "pump" ? play("fill", "fu_play_fill", !(S.step === "run" && p.state === "free")) : S.job === "charger" ? play("away", "fu_u_play_code", S.step !== "home" || !!kept()) : play("in", "fu_u_play_in", b !== "drive_in") + play("done", "fu_u_play_done", b !== "washing") + (b === "broken" ? play("works", "fu_u_play_works", false) : play("broke", "fu_u_play_broke", false))}${play("code", "fu_u_play_type", !(S.step === "code" || S.step === "fleet"))}</span>`;
  const paper = $("#paper"); paper.hidden = S.step !== "done" || !V.what; applyRoot(paper, W); paper.innerHTML = S.step === "done" ? `<strong>${esc(t("receipt"))}</strong><span>${esc(V.what)}</span><span>${esc(C.date(Date.now()))} ${esc(C.clock(Date.now()))}</span><span>${esc(t("not_tax"))}</span>` : "";
}
const WHY: Record<string, string> = { ...FV_WHY, fu_why_pin: "fu_u_bad_pin", fu_why_card: "fu_u_bad_pin", fu_why_wrong_fuel: "fu_u_bad_fuel", fu_why_limit: "fu_u_limit", fu_why_wash_code: "fu_u_bad_code", fu_why_code_wait: "fu_w_code_locked", fu_why_member_day: "fu_u_today", fu_why_bay_broken: "fu_u_closed", fu_why_reserved: "fu_w_busy" };
const tell = (r: FuRes, how = "fd_type_again"): boolean => { if (r.ok) return true; V.msg = t(WHY[r.why ?? ""] ?? "fu_w_busy"); V.how = t(r.why === "fu_why_wrong_fuel" ? "fu_which_fuel" : r.why === "fu_why_limit" ? "fd_ask_manager" : r.why === "fu_why_code_wait" ? "fd_wait_retry" : how); return false; };
const wait = (w: typeof V.wait, ref: string): void => { V.wait = w; V.ref = ref; V.at = Date.now(); S.step = "card"; };
function act(a: string): void {
  if (Date.now() - WOKE < 400) return;                       // the touch that woke the screen presses nothing under it
  if (VE.act(a)) return;
  const [k = "", v = "", w = ""] = a.split(":"); if (k !== "help" && k !== "ra") { V.msg = ""; V.how = ""; }
  if (k === "help") V.help = true;
  else if (k === "ra") { R.press("screen", [...document.querySelectorAll<HTMLElement>("#screen h2,#screen h3,#screen p,#screen dt,#screen dd,#screen .kchoice,#screen .primary")].map((e) => [...e.querySelectorAll("strong"), e].slice(0, 1).map((x) => x.textContent ?? "").join("")).join(". "), V.speak || S.lang); return; }
  else if (k === "own") V.speak = "";
  else if (k === "end") { clear(); S.step = "home"; }
  else if (k === "back") { if (S.step === "card" || S.step === "run") { draw(); return; } if (S.step === "done") { clear(); S.step = "home"; } else if (TRAIL?.canBack()) { TRAIL.back(); return; } else { clear(); S.step = "home"; } }
  else if (k === "go") { const l = V.speak; clear(); V.speak = l; S.step = v as Step; if (v === "fleet" || v === "other") V.grade = "diesel"; }
  else if (k === "grade") V.grade = v as FuGrade; else if (k === "money") V.money = Number(v); else if (k === "prog") V.prog = v;
  else if (k === "pay") pay(v, w === "mobile_money" ? "mobile_money" : "card");
  else if (k === "fleet") { const km = V.km.trim() ? fuRead(V.km, 0, C.locale()) : undefined; if (km === null) { V.msg = t("fu_w_reading"); V.how = t("fd_type_again"); } else if (tell(FL.begin("P1", FLEET.card, { pin: plainDigits(V.pin), grade: V.grade, ...(km === undefined ? {} : { odometer: km }) }))) { V.fleet = true; V.pin = ""; S.step = "run"; } }
  else if (k === "other") { const r = OUT.card("P1", "sample-card", V.grade); if (tell(r)) wait("other", r.id!); }
  else if (k === "net") { const r = OUT.driver("roaming", "E1", "sample-driver"); if (tell(r)) wait("net", r.id!); }
  else if (k === "code") { if (tell(WA.enter("B1", plainDigits(V.code).replace(/\s/g, "")))) { V.code = ""; S.step = "run"; } }
  else if (k === "stopcharge") { const c = EV.list.find((x) => x.id === V.charge); if (c && S.step === "run") { EV.end(c.point, Math.max(WH, EV.given(c))); EV.leave(c.point); if (V.fleet) { OUT.finish(V.ref); finish(`${t("fu_charge")}, ${fvQty(X, EV.given(c), "kwh")}`); draw(); return; } V.paid = EV.due(c); const r = EV.pay(c.id, "card", V.paid, ""); if (tell(r)) wait("pay", r.id!); } }
  else if (k === "play") played(v);
  draw();
}
function pay(kind: string, way: "card" | "mobile_money"): void {
  if (kind === "fill") { const r = P.prepay("P1", V.grade, V.money, way, ""); if (tell(r)) wait("fill", r.id!); }
  else if (kind === "hold") wait("hold", "");
  else if (kind === "wash" && V.prog) { const id = `wb-${now()}-${WA.buys.length}`; if (tell(WA.buy(id, "B1", V.prog))) wait("wash", id); }
}
/** The buttons under the unit: the car and the machine. */
function played(v: string): void {
  if (v === "code") { if (S.step === "code") V.code = WASH_CODE; else { V.pin = FLEET.pin; V.km = "48210"; } }
  else if (v === "away") EV.hold("E1", "c9", now(), now() + 1800, "m1");
  else if (v === "fill" && S.step === "run") { const nz = `P1-${V.grade === "petrol" ? 1 : 2}`; NO += 1; P.up("P1", nz, P.meters[nz]!, NO); }
  else if (v === "in" || v === "done" || v === "works" || v === "broke") {
    WA.said("B1", v); if (v === "done" && S.step === "run") finish(t(WA.programme(V.prog)?.name ?? "fu_i_wash"));
    if (v === "broke" && S.step === "run") { const owed = WA.buys.find((x) => x.state === "refund_due"); if (owed) WA.answered(owed.id, true); const l = V.speak; clear(); V.speak = l; S.step = "home"; V.msg = t(owed ? "fu_u_broke_money" : "fu_u_broke_code"); V.how = t("fd_wait_retry"); }
  }
}
function finish(what: string): void { V.what = what; V.wait = ""; S.step = "done"; }
/** The provider's answer, a moment later (a sample answer here): only that starts a pump, a charge or a wash. */
function provider(): boolean {
  if (S.step !== "card" || !V.wait || !S.online || Date.now() - V.at < 1800) return false; const ok = !S.fail, w = V.wait; V.wait = "";
  if (w === "fill" || w === "pay") P.confirm(V.ref, ok); if (w === "wash") WA.answered(V.ref, ok);
  if (w === "other" || w === "net") {
    P.write("outside.said", { id: V.ref, ok, most: null }, "provider", `outside:${V.ref}/said`); OUT.follow(); V.fleet = ok; if (!ok) { S.step = "home"; V.msg = t("fu_u_said_no"); V.how = t("fu_y_pay_way"); return true; }
    if (w === "net") { const r = OUT.charge(V.ref, { meter: WH, most: 50_000, seen: true }); if (!r.ok) { S.step = "home"; tell(r, "fd_wait_retry"); return true; } V.charge = r.id!; } S.step = "run"; return true;
  }
  if (w === "hold" && ok) { const r = EV.start("E1", { meter: WH, most: 50_000, seen: true, who: "unit" }); if (r.ok) { V.charge = r.id!; S.step = "run"; } else { S.step = "home"; tell(r, "fd_wait_retry"); } return true; }
  if (w === "pay" && ok) { const c = EV.list.find((x) => x.id === V.charge)!; finish(`${t("fu_charge")}, ${fvQty(X, EV.given(c), "kwh")}, ${money(V.paid)}`); return true; }
  if (ok) S.step = "run"; else { S.step = w === "fill" ? "much" : w === "wash" ? "buy" : w === "pay" ? "home" : "home"; V.msg = t("fu_y_failed"); V.how = t("fd_try_again"); } return true;
}
/** The sample pump and charger move on; the pump stops by itself when the tank is full or the amount is reached. */
function moves(): boolean {
  if (S.step !== "run") return false;
  if (S.job === "pump") { const p = P.now_["P1"]!; if (p.state !== "filling") return false; const most = P.mayGive("P1"), room = Math.min(24_310 - p.qty, most ?? Infinity), give = Math.min(2_730, room); if (give > 0) P.flow("P1", p.from + p.qty + give); if (room - give <= 0) { P.down("P1", p.from + p.qty, NO); const f = P.fills.at(-1)!; V.back = f.back?.amount ?? 0; finish(V.fleet ? `${t(FV_GRADE[f.grade]!)}, ${fvQty(X, f.qty, "litre")}` : t("fu_y_done", { qty: fvQty(X, f.qty, "litre"), amount: money(f.amount) })); } return true; }
  if (S.job === "charger" && S.ticks % 3 === 0) { WH += 34; EV.meter("E1", WH); return true; } return S.job === "wash" && S.ticks % 25 === 0;
}
const JOBS: readonly (readonly [Job, string])[] = [["pump", "fu_y_pay_here"], ["charger", "fu_charge"], ["wash", "fu_i_wash"]];
function panel(): void {
  $("#panel").innerHTML = `<label class="center"><span>${esc(t("fu_u_job"))}</span> <select id="cJob">${JOBS.map(([k, w]) => `<option value="${k}"${S.job === k ? " selected" : ""}>${esc(t(w))}</option>`).join("")}</select></label>${panelHtml(["online", "fail", "country", "dark", "lang", "turn"], S, W, C)}${DEV.control()}`;
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["pump", "how_much", "pay_waits", "not_paid", "lift_nozzle", "filling", "filled", "fleet_card", "wrong_pin", "wrong_fuel", "fleet_filled", "other_card", "other_asks", "other_no", "other_filling", "stopped", "charger", "charger_kept", "charging", "charge_paid", "network_asks", "network_no", "network_charging", "network_charge_done", "wash", "wash_code", "wrong_code", "code_wait", "buy_wash", "drive_in", "washing", "washed", "wash_broke", "own_language", "help_called", "offline", "still-there", "welcome-screen"], (k) => {
    VE.state = "live"; WOKE = 0; seed(); clear(); S.step = "home"; S.fail = false; S.online = true; TRAIL?.clear("visit_end"); const answer = (): void => { V.at = 0; provider(); }, u = unitMinor();
    S.job = /charg|network/.test(k) ? "charger" : /wash|code|drive/.test(k) ? "wash" : "pump";
    if (k === "still-there" || k === "welcome-screen") { if (k === "still-there") act("go:much"); VE.show(k === "still-there" ? "ask" : "welcome"); panel(); draw(); return; }
    if (["how_much", "pay_waits", "not_paid", "lift_nozzle", "filling", "filled"].includes(k)) { act("go:much"); act(`money:${50 * u}`); } if (["pay_waits", "not_paid", "lift_nozzle", "filling", "filled"].includes(k)) act("pay:fill:card"); if (k === "not_paid") { S.fail = true; answer(); S.fail = false; } if (["lift_nozzle", "filling", "filled"].includes(k)) answer();
    if (["fleet_card", "wrong_pin", "wrong_fuel", "fleet_filled"].includes(k)) { act("go:fleet"); if (k !== "fleet_card") { act("play:code"); if (k === "wrong_pin") V.pin = "1111"; if (k === "wrong_fuel") act("grade:petrol"); act("fleet"); } }
    if (k.startsWith("other_")) { act("go:other"); if (k !== "other_card") act("other"); if (k === "other_no") { S.fail = true; answer(); S.fail = false; } if (k === "other_filling") answer(); }
    if (k.startsWith("network_")) { act("net"); if (k === "network_no") { S.fail = true; answer(); S.fail = false; } if (/charg/.test(k)) { answer(); WH = 12_400; EV.meter("E1", WH); } if (k === "network_charge_done") act("stopcharge"); }
    if (["filling", "filled", "fleet_filled", "other_filling"].includes(k)) { act("play:fill"); for (let i = 0; i < (k === "filling" || k === "other_filling" ? 3 : 12); i++) moves(); } if (k === "stopped") P.stop(null, "");
    if (k === "charger_kept") act("play:away"); if (k === "charging" || k === "charge_paid") { act("pay:hold:card"); answer(); WH = 12_400; EV.meter("E1", WH); } if (k === "charge_paid") { act("stopcharge"); answer(); }
    if (["wash_code", "wrong_code", "code_wait"].includes(k)) act("go:code"); if (k === "wrong_code" || k === "code_wait") for (let i = 0; i < (k === "code_wait" ? 5 : 1); i++) { V.code = "00000000"; act("code"); }
    if (k === "buy_wash") { act("go:buy"); act("prog:full"); } if (["drive_in", "washing", "washed", "wash_broke"].includes(k)) { act("go:code"); act("play:code"); act("code"); } if (["washing", "washed", "wash_broke"].includes(k)) act("play:in"); if (k === "washed") act("play:done"); if (k === "wash_broke") act("play:broke");
    if (k === "own_language") V.speak = S.lang === "fr" ? "en" : "fr"; if (k === "help_called") act("help"); if (k === "offline") S.online = false; panel(); draw();
  });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  for (const k of ["pointerdown", "keydown"] as const) document.addEventListener(k, (e) => { if (!e.isTrusted || (e.target as HTMLElement).closest?.("#panel, #stateButtons")) return; if (VE.touch()) { WOKE = Date.now(); if (k === "keydown") { e.preventDefault(); e.stopImmediatePropagation(); } } }, true);
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  $("#screen").addEventListener("change", (e) => { const el = e.target as HTMLSelectElement; if (el.matches("[data-lang-pick]")) { V.speak = el.value; draw(); } });
  $("#screen").addEventListener("input", (e) => { const el = e.target as HTMLInputElement, f = el.dataset["field"]; if (f === "pin" || f === "km" || f === "code") V[f] = plain(el.value).slice(0, 14); });
  $("#panel").addEventListener("change", (e) => {
    const el = e.target as HTMLInputElement & HTMLSelectElement; if (DEV.change(el)) return;
    if (el.id === "cJob") { S.job = el.value as Job; seed(); clear(); S.step = "home"; draw(); return; }
    const was = S.country; if (panelChange(el, S, DATA)) panel(); if (S.country !== was) { seed(); clear(); S.step = "home"; } draw();
  });
  document.addEventListener("keydown", (e) => { if (DEV.key(e)) return; if (e.key === "Enter" && (e.target as HTMLElement).closest("#kCode")) act("code"); else if (e.key === "Enter" && (e.target as HTMLElement).closest("#kPin,#kKm")) act("fleet"); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (provider() || moves()) draw(); VE.tick(); }, 400);   // the person walked away: nothing of theirs stays on the screen
  REFIT = fitRig($("#rig"), 420); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
