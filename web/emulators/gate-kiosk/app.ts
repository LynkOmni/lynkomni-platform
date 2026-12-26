/** LynkGate pay kiosk (build section 9; GATE UPDATE, master blueprint section 90, emulator gate.kiosk). The driver pays before walking
 *  back to the car: they scan the ticket or type the plate, see what is due, and pay in cash, by card or by mobile money. Cash works
 *  with no connection and the change comes out; any other way counts only when its provider answers. The receipt comes out of the slot
 *  and the screen says by when to reach the exit. A road charge is paid by plate and an account is topped
 *  up the same way. Help and Read this aloud are one press away on every screen, in the language the person picks for this visit. The visit clears itself, so the next person
 *  sees nothing of the last one. The real engine is ts/src/gatelive.ts LiveGate. Sample data only. */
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
import { LiveGate } from "../../../ts/src/gatelive.js";
import { brandMark } from "../../../ts/src/brand.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { plainDigits } from "../../../ts/src/freetools.js";
import { gvNotes } from "../../../ts/src/gateview.js";
import { LiveFreeFlow } from "../../../ts/src/gateflowlive.js";
import { VisitEnd } from "../../../ts/src/visitend.js";
import type { VeLook } from "../../../ts/src/visitend.js";
import { ReadAloud, readAloudHtml, readAloudNote } from "../../../ts/src/readaloud.js";

declare const DATA: Build;
type For = "park" | "road" | "top";
type Step = "amount" | "home" | "find" | "due" | "cash" | "card" | "done";
const S: PanelState & { step: Step; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", step: "home", ticks: 0 };
/** This visit only: cleared when the person ends it or walks away. */
const V = { what: "park" as For, bills: [] as string[], acc: "", add: 0, speak: "", plate: "", ticket: "", stay: "", msg: "", how: "", put: 0, back: 0, change: 0, paid: 0, help: false, card: "", at: 0 };
const W = new Words(DATA.i18n, () => V.speak || S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => V.speak || S.lang);
const $ = <E extends HTMLElement>(sel: string): E => document.querySelector(sel) as E;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });

// ---- the real engine, with a sample car park; the kiosk holds its own cash box
const H = 3600;
let SHIFT = 0;
const now = (): number => Math.floor(Date.now() / 1000) + SHIFT;
const PEOPLE = [{ id: "m1", role: "manager" }, { id: "kiosk", role: "cashier" }];
let P = new LiveGate(PEOPLE, "sample", now), F: LiveFreeFlow, TICKET = "", FRESH = "";
const PLATES = ["LK 204 A", "LK 317 B", "LK 440 C", "LK 512 D"];                          // sample plates: parked long, parked just now, passed a road gate, has an account; in no country's own format
const EXIT = 900;                                                  // fifteen minutes to reach the exit
function seed(): void {
  P = new LiveGate(PEOPLE, "sample", now);
  const s = P.addSite({ name: "Sample", kind: "parking", currency: C.pack().currency, spaces: 40, exit_s: EXIT, parking: { free_s: 900, steps: [{ up_to_s: H, price: 200 }, { up_to_s: 3 * H, price: 500 }], block_s: H, block: 100, day_max: 1500 } }, "m1").id!;
  const lane = P.addLane({ site: s, name: "1", dir: "in", types: ["plate", "manual"] }, "m1").id!;
  const goIn = (plate: string, h: number): string => { SHIFT = Math.round(-h * H); P.arrive(lane, { plate }); const r = P.open(lane); P.through(r.id!, 1); return r.ticket ?? ""; };
  TICKET = goIn(PLATES[0]!, 5.5); FRESH = goIn(PLATES[1]!, 0.1); SHIFT = 0; P.openDrawer(s, "kiosk", 50_000);
  P.addAccount({ name: "Sample", kind: "prepaid", site: s, plates: [PLATES[3]!] }, "m1");
  F = new LiveFreeFlow([{ id: "a", at_m: 0 }, { id: "b", at_m: 12_000 }], { classes: { car: 0 }, per_km: { car: 25 } }, { single_m: 6000, pay_days: 21, remind_days: 10, late_fee: 100 }, "sample", PEOPLE, now);
  F.read({ id: "r1", point: "a", t: now() - 30 * H, plate: PLATES[2]!, sure: 99 }); F.read({ id: "r2", point: "b", t: now() - 30 * H + 600, plate: PLATES[2]!, sure: 99 }); F.billTrips();
}
const clock = (s: number): string => C.clock(s * 1000);
const money = (n: number): string => C.money(n);
const bills = () => F.bills.filter((b) => V.bills.includes(b.id) && b.state !== "paid" && b.state !== "cancelled");
const due = (): number => (V.what === "road" ? bills().reduce((n, b) => n + b.amount + b.fee, 0) : V.what === "top" ? V.add : V.stay ? P.owed(V.stay).due : 0);
const chosen = (): string => (V.what === "road" ? V.bills.join("+") : V.what === "top" ? V.acc : V.stay);
const pay = (way: "cash" | "contactless" | "mobile_money", given = 0) => (V.what === "road" ? P.payBills(V.bills, due(), way, "kiosk", given) : V.what === "top" ? P.topUp(V.acc, way, V.add, "kiosk", given) : P.payStay(V.stay, way, "kiosk", given));
/** A road charge is paid only once its payment is. */
const settle = (): void => { if (V.what === "road") for (const b of bills()) F.paid(b.id, b.amount + b.fee); };
const R = new ReadAloud(() => draw());
const TITLE: Record<For, string> = { park: "ga_k_pay", road: "ga_k_road", top: "ga_k_top" };
function clear(): void { R.stop(); Object.assign(V, { what: "park", bills: [], acc: "", add: 0, speak: "", plate: "", ticket: "", stay: "", msg: "", how: "", put: 0, back: 0, change: 0, paid: 0, help: false, card: "", at: 0 }); }

// ---- the screens
const bar = (title: string): string => `<div class="kbar"><button type="button" class="kback" data-act="back" aria-label="${esc(t("back"))}">${icon("ui-arrow-left")}</button><h2>${esc(title)}</h2></div>`;
/** Help is on every screen: staff at the control room see which kiosk called. With no connection the call is shown as queued, never as made. */
const help = (): string => (V.help ? (S.online ? noticeHtml(t, { level: "info", text: t("ga_k_help_sent") }) : `<p class="kwait" role="status">${icon("ui-phone")}<span>${esc(t("ga_k_help"))}</span>${chip("queued")}</p>`) : `<div class="krow"><button type="button" class="ghost khelp" data-act="help">${icon("ui-phone")}${esc(t("ga_k_help"))}</button>${readAloudHtml(t, esc, R, "screen")}</div>`) + (V.help ? `<div class="krow">${readAloudHtml(t, esc, R, "screen")}</div>` : "") + readAloudNote(t, R, "screen");
const offline = (): string => (S.online ? "" : noticeHtml(t, { level: "info", text: t("ga_k_offline") }));
const choice = (a: string, i: string, title: string, sub = ""): string => `<button type="button" class="kchoice" data-act="${a}">${icon(i)}<span><strong>${esc(t(title))}</strong>${sub ? `<span>${esc(t(sub))}</span>` : ""}</span></button>`;
/** The person picks their language for this visit; one button brings the kiosk's own back. */
function speak(): string {
  if (V.speak && V.speak !== S.lang && !S.lang.startsWith("xx")) { const own = DATA.i18n[S.lang]!; return `<p class="klang" role="status"><span>${esc(t("ppl_at_lang_on", { lang: DATA.i18n[V.speak]!.native }))}</span><button type="button" class="ghost" data-act="own" lang="${esc(S.lang)}" dir="${own.dir}">${esc((own.texts["ppl_at_lang_back"] ?? "").replace("{lang}", own.native))}</button></p>`; }
  return `<label class="field" for="kLang"><span>${esc(t("language"))}</span><select id="kLang" data-lang-pick data-own-from="languages" data-own-word="mo_your_languages">${Object.entries(DATA.i18n).map(([c, p]) => `<option value="${esc(c)}" lang="${esc(c)}" dir="${p.dir}"${c === S.lang ? " selected" : ""}>${esc(p.native)}</option>`).join("")}</select></label>`;
}
function home(): string {
  return `<div class="khome" data-wait-area data-shape="tiles">${brandMark(DATA.brand.places, "customer-welcome", S.dark, "kmark")}<h2>${esc(t("welcome"))}</h2>${offline()}
    ${choice("go:park", "product-gate", "ga_k_pay", "ga_k_pay_sub")}${choice("go:road", "ui-route", "ga_k_road", "ga_k_road_sub")}${choice("go:top", "ui-pay-wallet", "ga_k_top", "ga_k_top_sub")}${V.help ? "" : speak()}</div>`;
}
function findHtml(): string {
  const park = V.what === "park";
  return `${bar(t(TITLE[V.what]))}${V.msg ? noticeHtml(t, { level: "error", text: V.msg, how: V.how, field: "kPlate" }) : ""}${park ? choice("scan", "ui-qr", "ga_k_scan", "ga_k_no_ticket") : ""}
    <label class="field" for="kPlate"><span>${esc(t("ga_plate"))}</span><input id="kPlate" data-field="plate" value="${esc(V.plate)}" placeholder="${PLATES[{ park: 0, road: 2, top: 3 }[V.what]]}" autocomplete="off" dir="ltr"></label>
    ${park ? `<label class="field" for="kTicket"><span>${esc(t("ppl_qu_check_label"))}</span><input id="kTicket" data-field="ticket" value="${esc(V.ticket)}" placeholder="${esc(TICKET.slice(2))}" inputmode="numeric" autocomplete="off"></label>` : ""}
    <button type="button" class="primary" data-act="find">${esc(t(park ? "ga_k_find" : "next"))}</button>`;
}
function amount(): string { return `${bar(t("ga_k_top"))}<h3>${esc(t("ga_k_amount"))}</h3><div class="kamounts">${[500, 1000, 2000, 5000].map((n) => `<button type="button" class="kchoice" data-act="add:${n}"><strong>${esc(money(n))}</strong></button>`).join("")}</div>`; }
function bill(): string {
  const q = P.stays.find((x) => x.id === V.stay), d = due(), fee = V.what === "road" ? bills().reduce((n, b) => n + b.fee, 0) : 0;
  const line = V.what === "road" ? t("ga_k_passages", { n: V.bills.length }) + (fee ? ` · ${t("ga_k_late_fee", { amount: money(fee) })}` : "") : V.what === "top" ? `${t("ga_plate")}: ${V.plate}` : q ? `${t("ga_ticket_is", { n: q.id.slice(2) })} · ${t("ga_came", { time: clock(q.came) })}` : "";
  const head = `<section class="card"><p>${esc(line)}</p><p class="kdue">${esc(d ? t("ga_to_pay", { amount: money(d) }) : t("ga_k_nothing"))}</p></section>`;
  if (!d) return `${bar(t(TITLE[V.what]))}${head}<button type="button" class="primary" data-act="end">${esc(t("done"))}</button>`;
  const ways = [`<button type="button" class="kchoice" data-act="pay:cash">${icon("ui-float")}<span><strong>${esc(t("method_cash"))}</strong></span></button>`, ...(S.online ? ([["contactless", "method_card", "card", "ui-pay-card"], ["mobile_money", "method_mobile_money", "mobile_money", "ui-pay-mobile-money"]] as const).filter(([, , m]) => C.methodOk(m, S.realUser)).map(([w, k, , i]) => `<button type="button" class="kchoice" data-act="pay:${w}">${icon(i)}<span><strong>${esc(t(k))}</strong></span></button>`) : [])];
  return `${bar(t(TITLE[V.what]))}${V.msg ? noticeHtml(t, { level: "error", text: V.msg, how: V.how }) : ""}${V.back ? noticeHtml(t, { level: "info", text: t("ga_k_change", { amount: money(V.back) }) }) : ""}${head}${offline()}<h3>${esc(t("ga_k_how"))}</h3>${ways.join("")}`;
}
function cash(): string {
  return `${bar(t("method_cash"))}<section class="card"><p class="kdue">${esc(t("ga_to_pay", { amount: money(due()) }))}</p><p>${esc(t("ga_k_put_cash"))}</p><p aria-live="polite"><strong>${esc(t("ga_k_so_far", { amount: money(V.put) }))}</strong></p></section>`;
}
function card(): string { return `<div class="khome">${icon("ui-pay-card", "ic kbig")}<h2>${esc(t("ga_to_pay", { amount: money(due()) }))}</h2><p>${esc(t(P.pays.find((p) => p.id === V.card)?.way === "contactless" ? "ga_k_tap" : "waiting_partner"))}</p><p>${chip("sent")}</p></div>`; }
function done(): string {
  return `<div class="khome"><span class="bigcheck">${icon("ui-check")}</span><h2>${esc(t("thanks"))}</h2><p><strong>${esc(t(V.what === "top" ? "ga_k_added" : "ga_k_paid", { amount: money(V.paid) }))}</strong></p>${V.change ? `<p class="kdue">${esc(t("ga_k_change", { amount: money(V.change) }))}</p>` : ""}${V.what === "park" ? `<p>${esc(t("ga_k_exit", { time: clock(V.at + EXIT) }))}</p>` : ""}<button type="button" class="primary" data-act="end">${esc(t("done"))}</button></div>`;
}
const screen = (): string => {
  if (["due", "cash", "card", "done"].includes(S.step) && !chosen()) S.step = "home";
  if (S.step === "cash" && !due()) S.step = "due";
  if (S.step === "amount" && !V.acc) S.step = "home";
  return S.step === "amount" ? amount() : S.step === "find" ? findHtml() : S.step === "due" ? bill() : S.step === "cash" ? cash() : S.step === "card" ? card() : S.step === "done" ? done() : home();
};
/** One visit at a time (ts/src/visitend.ts): asks "Are you still there?" and ends a forgotten visit; notes already put in come back out first. A payment on its way holds the visit. */
let WOKE = 0;
const VE = new VisitEnd({ now: Date.now, place: () => (S.step === "done" ? "finished" : S.step === "home" && !V.speak && !V.help ? "start" : "visit"), busy: () => S.step === "card", draw: () => draw(), end: () => { if (V.put) giveBack(); clear(); S.step = "home"; draw(); } });
const veLook = (): VeLook => ({ t, num: (n) => new Intl.NumberFormat(C.locale()).format(n), icon: (id) => icon(id), logo: brandMark(DATA.brand.places, "customer-welcome", S.dark, "kmark"), touch: DM.touch(), still: reducedMotion(),
  cards: [["product-gate", "ga_k_pay", "ga_k_pay_sub"], ["ui-route", "ga_k_road", "ga_k_road_sub"], ["ui-pay-wallet", "ga_k_top", "ga_k_top_sub"]].map(([i, a, b]) => ({ icon: i!, title: t(a!), text: t(b!) })) });
/** Touch or buttons only (DEVICE 48.17.14): a kiosk with physical buttons works with arrows, OK and Back alone. */
const DM = new DeviceMode(DEVICES, "self-order-kiosk");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => { act("back"); }, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "gate.kiosk", "Pay kiosk", { short_side: 1080, touch: true, camera: true, speaker: true, device_print: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
const KW = wireKit(KIT, { t, icon: (id, cls) => icon(id, cls), online: () => S.online, redraw: () => draw() });
let REFIT: (() => void) | undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".kiosk"), screens: [$("#screen")], turn: S.turn, width: 420, sidewaysWidth: 680, shape: { width: 1080, height: 1920, device: "self-order-kiosk" } }, REFIT);
/** Back and Forward (NAVIGATION UPDATE 102): one visit; the start and the end of a visit clear the trail, a payment on its way holds it. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => ({ id: S.step, path: "/gate/kiosk", step: S.step === "home" ? undefined : S.step }), state: S, keys: ["step"], draw: () => draw(), device: "tablet", scroll: () => $("#screen").querySelector<HTMLElement>(".kbody"), hold: () => S.step === "card" });
}
function draw(): void { drawScreen(); turnNow(); KW.after($("#screen")); wireNotices($("#screen")); if (S.step === "home" || S.step === "done") TRAIL?.clear("visit_end"); else TRAIL?.seen(); }
function drawScreen(): void {
  const el = $("#screen"); DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); const asks = VE.html(veLook()), body = asks || screen(); el.innerHTML = `<div class="kbody">${body}</div><div class="kfoot">${asks ? "" : help()}</div>`; if (VE.state === "ask") el.querySelector<HTMLElement>('[data-act="ve:go"]')?.focus({ preventScroll: true });
  $("#reader").setAttribute("aria-label", t("method_card"));
  const h = $("#hint"); applyRoot(h, W); h.innerHTML = S.step === "cash" ? `<span>${esc(t("ga_k_notes"))}</span><span class="notes">${gvNotes(due() - V.put).map((n) => `<button type="button" data-act="note:${n}">${esc(money(n))}</button>`).join("")}</span>` : "";
  const paper = $("#paper"); paper.hidden = S.step !== "done"; applyRoot(paper, W);
  paper.innerHTML = S.step === "done" ? `<strong>${esc(t("receipt"))}</strong>${V.what === "park" ? `<span>${esc(t("ga_ticket_is", { n: V.stay.slice(2) }))}</span>` : `<span>${esc(t(TITLE[V.what]))}</span>`}<span>${esc(t("ga_k_paid", { amount: money(V.paid) }))}</span><span>${esc(C.date(V.at * 1000))} ${esc(clock(V.at))}</span><span>${esc(t("not_tax"))}</span>` : "";
}
const fault = (msg: string, how: string): void => { V.msg = t(msg); V.how = t(how); };
function paid(amount: number, change = 0): void { V.paid = amount; V.change = change; V.at = now(); V.card = ""; S.step = "done"; }
function act(a: string): void {
  const [k = "", v = ""] = a.split(":"); if (VE.act(a)) return; if (k !== "help" && k !== "ra") { V.msg = ""; V.how = ""; }
  if (k === "help") V.help = true;
  else if (k === "ra") { R.press("screen", [...document.querySelectorAll<HTMLElement>("#screen h2,#screen h3,#screen p,#screen .kchoice,#screen .primary")].map((e) => [...e.querySelectorAll("strong"), e].slice(0, 1).map((x) => x.textContent ?? "").join("")).join(". "), V.speak || S.lang); return; }
  else if (k === "own") V.speak = "";
  else if (k === "add") { V.add = Number(v); S.step = "due"; }
  else if (k === "end") { clear(); S.step = "home"; }
  else if (k === "back") { if (S.step === "card") { draw(); return; } if (V.put) { giveBack(); draw(); return; } if (S.step === "done") { clear(); S.step = "home"; } else if (TRAIL?.canBack()) { TRAIL.back(); return; } else { clear(); S.step = "home"; } }
  else if (k === "go") { const l = V.speak; clear(); V.speak = l; V.what = v === "road" || v === "top" ? v : "park"; S.step = "find"; }
  else if (k === "scan") { V.ticket = TICKET.slice(2); V.plate = ""; look(); }
  else if (k === "find") look();
  else if (k === "pay" && v === "cash") { V.put = 0; V.back = 0; S.step = "cash"; }
  else if (k === "pay") { const r = pay(v === "mobile_money" ? "mobile_money" : "contactless"); if (r.ok) { V.card = r.id!; V.at = Date.now(); S.step = "card"; } }
  else if (k === "note" && S.step === "cash") note(Number(v));
  draw();
}
function look(): void {
  if (V.what !== "park") {
    const c = P.codeOf(V.plate), a = P.accounts.find((x) => !x.closed && x.kind === "prepaid" && !!c && x.plates.includes(c)); V.bills = F.bills.filter((b) => b.who === c && b.state !== "paid" && b.state !== "cancelled").map((b) => b.id); V.acc = a?.id ?? "";
    if (V.what === "road" ? !V.bills.length : !a) fault(V.what === "road" ? "ga_k_no_charge" : "ga_k_no_account", "ga_k_not_found_how"); else S.step = V.what === "road" ? "due" : "amount"; return;
  }
  const code = V.plate.trim() ? P.codeOf(V.plate) : null, id = `gt${plainDigits(V.ticket).replace(/\D/g, "")}`, q = P.stays.find((x) => x.left === null && (code ? x.plate === code : x.id === id));
  if (!q) { fault("ga_k_not_found", "ga_k_not_found_how"); return; }
  V.stay = q.id; S.step = "due";
}
/** Stopping halfway gives every note back. */
function giveBack(): void { V.back = V.put; V.put = 0; S.step = "due"; }
/** Each note counts at once; when enough is in, the change comes out. */
function note(n: number): void {
  V.put += n; const d = due(); if (V.put < d) return;
  const r = pay("cash", V.put); if (r.ok) { settle(); const c = r.change ?? 0; V.put = 0; paid(d, c); }
}
/** The provider's answer, a moment later (a sample answer here): only that pays. */
function provider(): boolean {
  if (S.step !== "card" || !V.card || !S.online || Date.now() - V.at < 1800) return false;
  const p = P.pays.find((x) => x.id === V.card)!, ok = !S.fail; P.answered(p.id, ok);
  if (ok) { settle(); paid(p.amount); } else { V.card = ""; S.step = "due"; fault("ga_k_failed", "ga_k_failed_how"); }
  return true;
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "fail", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["start", "still-there", "welcome-screen", "find", "not_found", "to_pay", "nothing_due", "road_find", "no_charge", "road_to_pay", "top_up", "amount", "added", "own_language", "cash", "some_cash", "notes_back", "change", "card", "card_failed", "help_called", "help_waiting"], (k) => {
    seed(); clear(); S.step = "home"; S.fail = false; S.online = true; TRAIL?.clear("visit_end"); VE.state = "live"; if (k === "still-there" || k === "welcome-screen") { if (k === "still-there") act("go:park"); VE.show(k === "still-there" ? "ask" : "welcome"); draw(); return; }
    if (k === "find" || k === "not_found") act("go:park"); if (k === "not_found") { V.plate = "LK 000"; act("find"); }
    if (["to_pay", "cash", "some_cash", "notes_back", "change", "card", "card_failed"].includes(k)) { act("go:park"); act("scan"); }
    if (k === "nothing_due") { act("go:park"); V.ticket = FRESH.slice(2); act("find"); }
    if (["road_find", "no_charge", "road_to_pay"].includes(k)) act("go:road"); if (k === "no_charge") { V.plate = "LK 000"; act("find"); } if (k === "road_to_pay") { V.plate = PLATES[2]!; act("find"); }
    if (["top_up", "amount", "added"].includes(k)) act("go:top"); if (k === "amount" || k === "added") { V.plate = PLATES[3]!; act("find"); } if (k === "added") { act("add:1000"); act("pay:cash"); act("note:1000"); }
    if (k === "own_language") V.speak = S.lang === "fr" ? "en" : "fr";
    if (["cash", "some_cash", "notes_back", "change"].includes(k)) act("pay:cash"); if (k === "some_cash" || k === "notes_back") act("note:500"); if (k === "notes_back") act("back"); if (k === "change") act("note:1000");
    if (k === "card") act("pay:contactless"); if (k === "card_failed") { fault("ga_k_failed", "ga_k_failed_how"); }
    if (k === "help_called" || k === "help_waiting") act("help"); if (k === "help_waiting") S.online = false; draw();
  });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  for (const k of ["pointerdown", "keydown"] as const) document.addEventListener(k, (e) => { if (!e.isTrusted || (e.target as HTMLElement).closest?.("#panel, #stateButtons")) return; if (VE.touch()) { WOKE = Date.now(); if (k === "keydown") { e.preventDefault(); e.stopImmediatePropagation(); } } }, true);
  document.addEventListener("click", (e) => { if (e.isTrusted && Date.now() - WOKE < 700 && (e.target as HTMLElement).closest("#screen")) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);   // the first touch only wakes the screen
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  $("#screen").addEventListener("change", (e) => { const el = e.target as HTMLSelectElement; if (el.matches("[data-lang-pick]")) { V.speak = el.value; draw(); } });
  $("#screen").addEventListener("input", (e) => { const el = e.target as HTMLInputElement, f = el.dataset["field"]; if (f === "plate" || f === "ticket") V[f] = plain(el.value).slice(0, 40); });
  $("#panel").addEventListener("change", (e) => {
    const el = e.target as HTMLInputElement & HTMLSelectElement;
    if (DEV.change(el)) return;
    if (panelChange(el, S, DATA)) panel(); draw();
  });
  document.addEventListener("keydown", (e) => { if (DEV.key(e)) return; if (e.key === "Enter" && (e.target as HTMLElement).closest("#kPlate,#kTicket")) act("find"); });
  window.setInterval(() => {
    S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (provider()) draw();
    VE.tick();
  }, 400);
  REFIT = fitRig($("#rig"), 420); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
