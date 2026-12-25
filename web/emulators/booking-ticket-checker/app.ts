/** LynkBooking ticket checker (build section 8; BOOKING UPDATE, master blueprint 64, emulator booking.ticket_checker). A phone at the
 *  door: a person signs in with their own PIN, scans a ticket or types its code, and the phone says at once whether to let the guests
 *  in. A ticket lets in once. It works with no internet, and then says plainly that it knows only the tickets it checked itself.
 *  Wrong codes in a row make it wait, so nobody can guess a ticket. The rules are ts/src/booklive.ts. Sample data only. */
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
import { designedState, panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { Country, EventLog, Words, appShortFooter, applyRoot, esc, panelChange, panelHtml, plain, randomBelow, stateButtons } from "../../../ts/src/emulator.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import type { BhLook } from "../../../ts/src/bookhouse.js";
import { bkAt, bkDate } from "../../../ts/src/booklive.js";
import { LiveLine } from "../../../ts/src/linelive.js";
import type { LnTicket } from "../../../ts/src/linelive.js";

declare const DATA: Build;
type View = "home" | "scan" | "result" | "trip";
const S: PanelState & { view: View; typed: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "home", typed: "", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so every check-in is tied to them. 8642 is the
 *  sample duress PIN: the device looks the same but shows no guests, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "g1", name: "Paul", role: "staff", pin: "1357", duress: "8642" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "booking-ticket-checker", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });
const PEOPLE = STAFF.staff.map((p) => ({ id: p.person, role: p.role === "staff" ? "desk" : p.role }));
const me = (): string => GATE.me()?.person ?? "";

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
let H: BookHouse, SAID: BhLook | null = null, SEEN: { at: number; look: BhLook }[] = [];
function seed(): void { H = startHouse(); SAID = null; SEEN = []; startTrip(); }

// ---- a trip on a line with stops: a ticket is good only from its own stop to its own stop (ts/src/linelive.ts). The list of the trip is on this phone.
let L: LiveLine, TRIP = "", STOP = 0, RIDE: { answer: ReturnType<LiveLine["look"]> | "wait"; ticket?: LnTicket } | null = null, RIDERS: { code: string; word: string }[] = [];
function startTrip(): void {
  const zone = C.pack().tz, by = "o1", day = bkDate(NOON, zone); L = new LiveLine(PEOPLE, now, { code: ticketCode, digest }); STOP = 0; RIDE = null; RIDERS = [];
  const stops = [["Central", 0], ["Market", 35], ["Lakeside", 80], ["Hillview", 150]] as const, route = L.addRoute({ name: "Hill Road", company: t("sample_shop"), currency: C.pack().currency, papers: null, stops: stops.map(([name, min]) => ({ name, min, zone })), fares: [{ from: 0, upto: [0, 200, 450, 900] }],
    rules: { cancel: "flexible", late_bp: 3000, moved_bp: 2500, ages: { child: 5000 }, early: null, seasons: [], weekdays: {}, codes: {}, women: "choice", per_person: null, drive_max_min: 900, bags: { free: 1, free_kg: 23, price: {}, most_kg: {}, lost_most: 0 } } }, by).id!;
  const bus = (name: string): string => L.addVehicle({ name, owner: name, lift: true, hold_kg: 900, seats: Array.from({ length: 28 }, (_, i) => ({ no: `${Math.floor(i / 4) + 1}${"ABCD"[i % 4]}`, kind: i ? "normal" as const : "wheelchair" as const, add: 0 })) }, by).id!;
  const go = (vehicle: string, minute: number): string => L.addTrip({ route, vehicle, driver: vehicle, date: day, minute }, by).id!; TRIP = go(bus("GHC 1"), 870); const other = go(bus("GHC 2"), 1080);
  const sell = (trip: string, from: number, to: number, n: number, chair = false): string[] => { const h = L.hold(trip, from, to, Array.from({ length: n }, (_, i) => ({ who: `${L.id("p")}-${i}`, age: 30, ...(chair ? { chair } : {}) })), { customer: L.id("c"), key: L.id("k"), source: "front_desk" }); return Object.values(L.paid(h.id!, h.total!, `cash:${h.id}`).codes ?? {}); };
  for (const [trip, a, b, n, chair] of [[TRIP, 0, 3, 3, false], [TRIP, 0, 2, 4, false], [TRIP, 1, 3, 2, false], [TRIP, 0, 3, 1, true], [other, 0, 3, 1, false]] as const) { const codes = sell(trip, a, b, n, chair); RIDERS.push({ code: codes[0]!, word: trip === other ? "bh_tr_other" : `${stops[a]![0]} – ${stops[b]![0]}` }); }
}

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const PATH = "/booking";
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [{ id: "home", kind: "action", title: t("bo_check_ticket"), act: "view:home" }, ...(GATE.limited ? [] : [{ id: "scan", kind: "action", title: t("bh_scan"), act: "view:scan" } as Entry])],
  account: () => sampleAccount(t, GATE.role() || "staff", ["staff", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});
const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
/** What the check says, with what to do: only "ok" lets someone in. */
function lookHtml(r: BhLook): string {
  const due = r.to_pay ? noticeHtml(t, { level: "info", text: t("bo_d_to_pay", { amount: C.money(r.to_pay, H.currency) }) }) : "";
  if (r.answer === "ok") return `${noticeHtml(t, { level: "success", text: t("bh_ok", { n: r.guests ?? 1 }), cls: "biglook" })}${due}`;
  if (r.answer === "wait") return noticeHtml(t, { level: "warning", text: t("bh_wait", { n: Math.max(1, H.waits()) }), how: t("bh_wait_how"), cls: "biglook" });
  const text = r.answer === "used" ? t("bo_d_used") : r.answer === "early" ? t("bo_d_early") : r.answer === "over" ? t("bo_d_over") : r.answer === "elsewhere" ? t("bo_d_elsewhere") : t("bo_d_not_valid");
  return noticeHtml(t, { level: "warning", text, how: t("bh_ask_desk"), cls: "biglook" });
}
const codeBox = (): string => `<label class="field" for="tkCode"><span>${esc(t("bo_ticket_code"))}</span><input id="tkCode" data-field="typed" data-sensitive value="${esc(S.typed)}" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr"></label>`;
const alone = (): string => (S.online ? "" : noticeHtml(t, { level: "info", text: t("bh_alone") }));
const short = (r: BhLook): string => t(r.answer === "ok" ? "bo_s_checked_in" : r.answer === "used" ? "bo_d_used" : r.answer === "early" ? "bo_d_early" : r.answer === "over" ? "bo_d_over" : r.answer === "elsewhere" ? "bo_d_elsewhere" : "bo_d_not_valid");
function home(): string {
  if (GATE.limited) return `<h2>${esc(t("bo_check_ticket"))}</h2>${codeBox()}<div class="stack"><button class="primary" data-act="check">${esc(t("bo_check_ticket"))}</button></div>${appShortFooter(C)}`;   // the quiet duress view: no guests and no numbers
  const x = H.inside(), list = SEEN.slice(0, 5);
  return `<h2>${esc(t("bo_check_ticket"))}</h2>${alone()}${x ? `<section class="mcard" aria-labelledby="c_in"><h3 id="c_in">${esc(`${clock(x.from)} · ${word(x.word)}`)}</h3><p>${esc(t("bh_in", { n: x.in, total: x.of }))}</p><progress max="${Math.max(1, x.of)}" value="${x.in}" aria-labelledby="c_in"></progress></section>` : ""}
    <div class="stack"><button class="primary" data-act="view:scan">${icon("ui-qr")}${esc(t("bh_scan"))}</button></div>
    <div class="stack"><button class="secondary" data-act="view:trip">${icon("ui-go-straight")}${esc(t("bh_tr_open"))}</button></div>
    ${codeBox()}<div class="stack"><button class="secondary" data-act="check" data-saves>${esc(t("bo_check_ticket"))}</button></div>
    ${list.length ? `<section aria-labelledby="c_l"><h3 id="c_l">${esc(t("bh_last"))}</h3><ul class="points" data-order="fixed" data-why="time_size">${list.map((s) => `<li>${icon(s.look.answer === "ok" ? "ui-check" : "ui-warning")}<div><strong>${esc(short(s.look))}</strong><span class="sub">${esc(clock(s.at))}</span></div></li>`).join("")}</ul></section>` : ""}${appShortFooter(C)}`;
}
/** A real phone reads the ticket with its camera; here a labelled sample ticket goes through the same check. */
function scanView(): string {
  return `${backLink()}<h2>${esc(t("bh_scan"))}</h2>${alone()}<section class="mcard" aria-labelledby="c_sm"><h3 id="c_sm">${esc(t("bd_sample"))}</h3><div class="stack">${H.samples.map((s, i) => `<button class="secondary" data-act="read:${i}">${icon("ui-qr")}${esc(`${word(s.word)} ${i + 1} · ${t("bo_guests_n", { n: s.guests })}`)}</button>`).join("")}<button class="secondary" data-act="read:x">${icon("ui-qr")}${esc(t("bh_other"))}</button></div></section>`;
}
function resultView(): string {
  const r = SAID!, b = r.booking ? H.B.get(r.booking) : undefined, s = b ? H.B.service(b.service) : undefined;
  return `${backLink()}<h2>${esc(b && s ? `${word(s.name)} · ${clock(b.from)}` : t("bo_check_ticket"))}</h2>${lookHtml(r)}${alone()}<div class="stack"><button class="primary" data-act="view:scan">${icon("ui-qr")}${esc(t("bh_next"))}</button></div>`;
}
/** Tickets on a trip: where the vehicle is now, who still comes in, who gets off, and one ticket after another. */
function tripView(): string {
  const r = L.route(L.trips.get(TRIP)!), all = L.aboard(TRIP), on = all.filter((x) => x.state === "boarded" && x.to > STOP).length, off = all.filter((x) => x.state === "boarded" && x.to === STOP).length, wait = all.filter((x) => x.state !== "boarded" && x.from === STOP).length, k = RIDE?.ticket;
  const text = !RIDE ? "" : RIDE.answer === "ok" && k ? noticeHtml(t, { level: "success", text: k.seat ? t("bh_tr_seat", { seat: k.seat, stop: r.stops[k.to]!.name }) : t("bh_tr_lap", { stop: r.stops[k.to]!.name }), cls: "biglook" })
    : RIDE.answer === "wait" ? noticeHtml(t, { level: "warning", text: t("bh_wait", { n: Math.max(1, H.waits()) }), how: t("bh_wait_how"), cls: "biglook" }) : noticeHtml(t, { level: "warning", text: RIDE.answer === "used" ? t("bo_d_used") : RIDE.answer === "other_trip" ? t("bh_tr_other") : RIDE.answer === "wrong_stop" ? t("bh_tr_stop") : t("bo_d_not_valid"), how: t("bh_ask_desk"), cls: "biglook" });
  return `${backLink()}<h2>${esc(`${clock(L.trips.get(TRIP)!.start)} · ${r.name}`)}</h2>${S.online ? "" : noticeHtml(t, { level: "info", text: t("bh_tr_alone") })}
    <label class="field" for="tkStop"><span>${esc(t("bh_tr_at"))}</span><select id="tkStop" data-field="stop" data-order="fixed" data-why="steps">${r.stops.slice(0, -1).map((s, i) => `<option value="${i}"${i === STOP ? " selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>${text}
    <ul class="points" data-order="fixed" data-why="most_used"><li>${icon("ui-user")}<strong>${esc(t("bh_tr_wait", { n: wait }))}</strong></li><li>${icon("ui-check")}<strong>${esc(t("bh_tr_on", { n: on }))}</strong></li><li>${icon("ui-arrow-left")}<strong>${esc(t("bh_tr_off", { n: off }))}</strong></li></ul>
    ${codeBox()}<div class="stack"><button class="primary" data-act="ride" data-saves>${esc(t("bo_check_ticket"))}</button></div>
    <section class="mcard" aria-labelledby="c_rm"><h3 id="c_rm">${esc(t("bd_sample"))}</h3><div class="stack">${RIDERS.map((s, i) => `<button class="secondary" data-act="rider:${i}">${icon("ui-qr")}${esc(s.word.startsWith("bh_") ? t("bh_other") : s.word)}</button>`).join("")}</div></section>`;
}
function rideLook(code: string): void {
  const d = digest(code.replace(/[\s-]/g, "")), at = now(), a = H.waits() > 0 ? "wait" as const : L.look({ digest: d, trip: TRIP, stop: STOP, by: me(), t: at }); if (a === "not_valid" && H.check("", me(), S.online, "by_hand").answer === "wait") RIDE = { answer: "wait" };
  else { const ticket = [...L.tickets.values()].find((x) => x.digest === d); RIDE = { answer: a, ...(ticket ? { ticket } : {}) }; if (a === "ok") LOG.emit("BookingCheckedIn", { booking_id: ticket!.order }, S.online ? "server" : "device"); } S.typed = "";
}
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "booking.ticket_checker", "Door phone", { short_side: 390, touch: true, camera: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the start, the scanner and an answer; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: "home", path: PATH, step: S.view === "home" ? undefined : S.view } : null),
    state: S, keys: ["view"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "phone" });
}
function back(): void { S.typed = ""; if (TRAIL?.canBack()) TRAIL.back(); else { S.view = "home"; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  const turned = DM.touch() ? S.turn ?? "upright" : "upright";      // TURN UPDATE 76.8: the phone is tried both ways
  document.querySelector(".phone")?.setAttribute("data-turn", turned);
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: DM.touch() ? "phone.touch" : "phone.keypad", width: 390, height: 844 })));
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-booking")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    if (S.view !== "home" && (GATE.limited || (S.view === "result" && !SAID))) S.view = "home";
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${S.view === "scan" ? scanView() : S.view === "result" ? resultView() : S.view === "trip" ? tripView() : home()}</div>${DSH.overlay()}`; }
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function look(code: string, how: "hardware" | "by_hand"): void {
  SAID = H.check(code, me(), S.online, how); if (SAID.answer !== "wait") SEEN.unshift({ at: now(), look: SAID });
  S.typed = ""; S.view = "result";
}
function act(a: string): void {
  if (GATE.act(a)) return;
  const [k = "", v = ""] = a.split(":");
  if (k === "back") { back(); return; }
  if (GATE.limited) { S.typed = ""; draw(); return; }
  if (k === "view") { S.view = v === "scan" ? "scan" : v === "trip" ? "trip" : "home"; S.typed = ""; RIDE = null; }
  else if (k === "rider") rideLook(RIDERS[Number(v)]?.code ?? "");
  else if (k === "ride") { if (S.typed.trim()) rideLook(S.typed); else { document.getElementById("tkCode")?.focus(); return; } }
  else if (k === "read") look(H.samples[Number(v)]?.code ?? "NOTATICKET", "hardware");
  else if (k === "check") { if (S.typed.trim()) look(S.typed, "by_hand"); else { document.getElementById("tkCode")?.focus(); return; } }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(DM.touch() ? ["online", "country", "dark", "lang", "turn"] : ["online", "country", "dark", "lang"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "home", "scan", "good", "to_pay", "used", "early", "over", "elsewhere", "not_valid", "too_many", "last_checked", "on_trip", "trip_ok", "trip_other", "trip_stop"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); S.view = "home"; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); S.view = "home"; S.typed = "";
      const n = ["good", "to_pay", "stay", "used", "early", "over", "elsewhere"].indexOf(k);
      if (k === "scan") S.view = "scan";
      if (n >= 0) act(`read:${n}`);
      if (k === "not_valid") act("read:x");
      if (k === "too_many") for (let i = 0; i < 6; i++) act("read:x");
      if (k === "on_trip" || k.startsWith("trip_")) { act("view:trip"); if (k !== "on_trip") act(`rider:${k === "trip_ok" ? 0 : k === "trip_other" ? 4 : 2}`); }
      if (k === "last_checked") { for (const i of [0, 1, 3, 4, 5]) act(`read:${i}`); act("view:home"); }
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; if (e.key === "Enter" && (e.target as HTMLElement).id === "tkCode") { e.preventDefault(); act(S.view === "trip" ? "ride" : "check"); return; } DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; if (el.dataset["field"] === "typed") S.typed = plain(el.value).slice(0, 40); });
  $("#screen").addEventListener("change", (e) => { const el = e.target as HTMLSelectElement; if (el.dataset["field"] === "stop") { STOP = Number(el.value) || 0; RIDE = null; draw(); } });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "country") { seed(); S.view = "home"; } if (S.online) H.back(); draw(); if (c.dataset["ctl"] === "turn") (window as unknown as { __refit: () => void }).__refit(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (GATE.tick() || (S.view === "result" && SAID?.answer === "wait" && H.waits() > 0 && S.ticks % 3 === 0)) draw(); }, 400);
  const base = Number($("#rig").dataset["width"]) || 400;
  (window as unknown as { __refit: () => void }).__refit = () => { const r = $("#rig"); document.documentElement.style.setProperty("--fit", String(Math.min(1, (r.clientWidth - 8) / (S.turn === "sideways" ? 800 : base)))); };
  addEventListener("resize", () => (window as unknown as { __refit: () => void }).__refit());
  (window as unknown as { __refit: () => void }).__refit();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
