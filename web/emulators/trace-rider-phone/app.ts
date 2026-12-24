/** LynkTrace rider phone (build section 7B; LOCATION UPDATE, master blueprint 91.5, emulator trace.rider). The rider signs in with their
 *  own PIN, reads the label of every parcel while loading, and at each stop takes the cash that is due, reads the seal and hands the
 *  parcel over with the receiver's own code, or says what went wrong and what happens next. The screens run on the real engines
 *  (ts/src/tracelive.ts LiveTrace, tracewide.ts LiveTraceWide, tracecare.ts LiveTraceCare): a recalled parcel is never loaded, five wrong
 *  codes stop until a person at the shop helps, and cash is recorded as the shop's. Works offline; sent when a link exists. No
 *  position, name or address is ever in an event. Sample data only. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, newId, panelChange, panelHtml, plain, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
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
import { LiveTrace } from "../../../ts/src/tracelive.js";
import type { TrNext, TrProblem, TrShipment } from "../../../ts/src/tracelive.js";
import { LiveTraceWide } from "../../../ts/src/tracewide.js";
import { LiveTraceCare } from "../../../ts/src/tracecare.js";
import { SHIPPING } from "../../../ts/src/shipping.generated.js";
import { mayShow, slotHtml, whyHtml } from "../../../ts/src/ads.js";

declare const DATA: Build;
type View = "home" | "load" | "stops" | "stop";
const S: PanelState & { view: View; open: string; typed: string; label: string; seal: string; msg: string; ok: string; ticks: number; failing: boolean; issue: string } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "home", open: "", typed: "", label: "", seal: "", msg: "", ok: "", ticks: 0, failing: false, issue: "" };
const AD = { on: false, why: false, reported: false };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each rider signs in with their own PIN, so every parcel and all cash is tied to a
 *  person. 8642 is the rider's sample duress PIN: the phone looks the same but shows no parcels or cash, while the alert leaves silently.
 *  Samples only: a real phone keeps a slow salted hash in its encrypted database. */
const STAFF = new StaffLock([
  { person: "d1", name: "Jean", role: "rider", pin: "1357", duress: "8642" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "trace-rider-phone", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engines, with sample data
const PEOPLE = [{ id: "o1", role: "owner" }, { id: "m1", role: "manager" }, { id: "r1", role: "driver" }], ME = "r1";
const now = (): number => Math.floor(Date.now() / 1000);
interface Stop { area: string; code: string; cash: number; paid: boolean; uid: string; back: boolean }
let LTR = new LiveTrace(PEOPLE, now), WIDE = new LiveTraceWide(LTR), BOXES = new LiveTraceCare(LTR), STOPS: Record<string, Stop> = {}, N = 0;
const right = (id: string, typed: string): boolean => STOPS[id]?.code === typed;   // a sample: real codes are kept only as digests and checked there
function seed(): void {
  LTR = new LiveTrace(PEOPLE, now); WIDE = new LiveTraceWide(LTR, right); BOXES = new LiveTraceCare(LTR); WIDE.hand = (id, x) => BOXES.handOver(id, { ...x, seals: S.seal.trim() ? { 1: S.seal } : {} }); STOPS = {}; N = 0;
  const t0 = now(), leg = { mode: "road" as const, carrier: "own", from: "shop", to: "door", leave: t0 - 600, arrive: t0 + 7200, cost: 0, currency: C.pack().currency };
  const send = (ref: string, weights: number[], area: string, cash: number): string => { const id = LTR.send({ ref, weights, legs: [leg], by: "m1" }).id!; STOPS[id] = { area, cash, paid: false, code: String(Math.floor(100000 + Math.random() * 900000)), uid: newId(), back: false }; return id; };
  const pack = (id: string, lot: string, seal: string): void => {
    const n = LTR.get(id)!.weights.length; BOXES.expect(id, [{ code: "rice", name: "Rice", qty: n, each: 100, origin: "", tariff: "" }], leg.currency, "m1");
    for (let p = 1; p <= n; p++) BOXES.pack(id, { piece: p, code: "rice", qty: 1, lot, by: "m1" });
    BOXES.close(id, { by: "m1", ...(seal ? { seals: { 1: seal } } : {}) });
  };
  pack(send("LT-2041", [1200, 900], "area_1", 8500), "A1", ""); pack(send("LT-2042", [700], "area_2", 0), "A1", "SL-7731"); pack(send("LT-2043", [2500], "area_3", 0), "A1", ""); pack(send("LT-2044", [600], "area_1", 0), "B9", "");
  BOXES.recall("rice", "B9", "the supplier asked for it back", "o1");
}
const round = (): TrShipment[] => LTR.shipments;
const stop = (): TrShipment | undefined => LTR.get(S.open);
const LOADED = (s: TrShipment, p: number): boolean => LTR.holder(s, p) !== "sender";
const all = (s: TrShipment): boolean => s.weights.every((_, i) => LOADED(s, i + 1));
const done = (s: TrShipment): boolean => LTR.receiverView(s.id)!.step === "delivered";
const held = (s: TrShipment): boolean => s.weights.some((_, i) => BOXES.heldNow(s.id, i + 1));
const left = (): number => round().reduce((n, s) => n + s.weights.filter((_, i) => { const h = LTR.holder(s, i + 1); return h !== "receiver" && !STOPS[s.id]!.back && !BOXES.heldNow(s.id, i + 1); }).length, 0);
const empty = (): boolean => round().every((s) => done(s) || !s.weights.some((_, i) => LOADED(s, i + 1)));   // nothing on board: between two trips
const cash = (): number => Object.values(STOPS).reduce((n, x) => n + (x.paid ? x.cash : 0), 0);
const label = (s: TrShipment, p: number): string => `${s.ref} ${p}/${s.weights.length}`;
const stateWord = (s: TrShipment): string => (done(s) ? t("trr_delivered") : STOPS[s.id]!.back ? t("trr_back") : held(s) ? t("trr_s_held") : all(s) ? t("trr_out") : t("trr_not_loaded"));
const problemWord = (p: TrProblem): string => t(p === "nobody_home" ? "trr_p_nobody_home" : p === "refused" ? "trr_p_refused" : p === "address_problem" ? "trr_p_address_problem" : "trr_p_damaged");
const nextWord = (n: TrNext): string => t(n === "new_time" ? "trr_n_time" : n === "pickup_point" ? "trr_n_pickup" : n === "return_to_sender" ? "trr_n_return" : n === "new_address" ? "trr_n_address" : "trr_n_wait");
const AT_DOOR = ["nobody_home", "address_problem", "refused", "damaged"] as const;
const PATH: Record<View, string> = { home: "/tracking", load: "/tracking/deliveries", stops: "/tracking/deliveries", stop: "/tracking/deliveries" };

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH[S.view] }),
  entries: (): Entry[] => [{ id: "load", kind: "action", title: t("trr_load"), act: "view:load" }, { id: "stops", kind: "action", title: t("trr_stops"), act: "view:stops" },
    ...(GATE.limited ? [] : round().map((s): Entry => ({ id: s.id, kind: "order", title: s.ref, subtitle: stateWord(s), act: `open:${s.id}` })))],
  account: () => sampleAccount(t, GATE.role() || "rider", ["rider", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
const note = (): string => (S.ok ? noticeHtml(t, { level: "success", text: S.ok }) : "");
/** One labelled card on LynkTrace Free, only between two trips: never with a parcel on board, at a stop or in the duress view. */
const ad = (): string => (S.view !== "home" || !empty() || GATE.limited || !mayShow("trace_rider_between_trips", { audience: "staff", ad_free: S.tier !== "free", country_on: AD.on, hosting: true }) ? ""
  : slotHtml("trace_rider_between_trips", { id: "sample-ad", text: t("ad_sample_text"), sample: true }, { t, esc, icon }) + (AD.why ? whyHtml({ t, esc, icon }) : "") + (AD.reported ? `<p class="ad-why" role="status">${esc(t("ad_reported"))}</p>` : ""));
function home(): string {
  const waiting = !S.online && LOG.pending().count ? designedState("sync_pending", t, DATA.statePictures, S.dark, null) : "", q = GATE.limited, n = q ? 0 : left(), ready = !q && round().some((s) => all(s) && !done(s)), back = q ? [] : round().filter((s) => STOPS[s.id]!.back);
  return `${waiting}<h2>${esc(t("trr_today"))}</h2>
    <section class="mcard" aria-labelledby="mRound"><h3 id="mRound">${esc(t("trr_stops"))}</h3><p><strong>${esc(n ? t("trr_round", { n }) : t("trr_empty"))}</strong></p>${cash() && !q ? `<p>${esc(t("trr_hand_in", { amount: C.money(cash()) }))}</p>` : ""}${back.length ? `<p>${esc(t("trr_back"))}: ${esc(back.map((s) => s.ref).join(", "))}</p>` : ""}</section>
    <div class="mgrid"><button class="${ready ? "secondary" : "primary"}" data-act="view:load">${esc(t("trr_load"))}</button><button class="${ready ? "primary" : "secondary"}" data-act="view:stops">${esc(t("trr_stops"))}</button></div>${ad()}${appShortFooter(C)}`;
}
function load(): string {
  const list = GATE.limited ? [] : round(), wait = list.flatMap((s) => s.weights.flatMap((_, i) => (LOADED(s, i + 1) || BOXES.where(s.id, i + 1).delivered ? [] : [label(s, i + 1)])));
  const samples = list.length ? [...wait, "LT-9000 1/1"] : [];
  return `${backLink()}<h2>${esc(t("trr_load"))}</h2>${note()}${S.msg ? noticeHtml(t, { level: "error", text: S.msg, field: "tLabel", how: t(S.msg === t("trr_held") ? "fd_ask_manager" : "fd_type_again") }) : ""}
    <label class="codebox">${esc(t("trr_label"))}<input id="tLabel" class="tlabel" aria-label="${esc(t("trr_label"))}" data-field="label" value="${esc(S.label)}" placeholder="LT-2041 1/2" autocomplete="off" autocapitalize="characters"></label>
    <button class="primary" data-act="read" ${S.label.trim() ? "" : "disabled"}>${icon("ui-receipt")}${esc(t("trr_check"))}</button>
    ${samples.length ? `<p class="hint">${esc(t("ad_sample"))}:</p><div class="tsamples" role="group" aria-label="${esc(t("ad_sample"))}">${samples.map((x) => `<button class="secondary" data-act="sample:${esc(x)}">${esc(x)}</button>`).join("")}</div>` : ""}
    ${list.length ? `<ul class="tlist" data-order="fixed" data-why="steps">${list.map((s) => `<li><strong>${esc(s.ref)}</strong><span>${s.weights.map((_, i) => `${LOADED(s, i + 1) ? icon("ui-check") : ""}${esc(t("trr_piece", { n: i + 1 }))}: ${esc(t(LOADED(s, i + 1) ? "trr_loaded" : "trr_not_loaded"))}`).join("<br>")}</span></li>`).join("")}</ul>` : `<p class="note">${esc(t("trr_empty"))}</p>`}`;
}
function stops(): string {
  const list = GATE.limited ? [] : round();
  return `${backLink()}<h2>${esc(t("trr_stops"))}</h2>${list.length ? `<ul class="jobs" data-order="fixed" data-why="time_size">${list.map((s) => `<li><button data-act="open:${s.id}"><strong>${esc(s.ref)}</strong><span>${esc(t(STOPS[s.id]!.area))}</span><span class="st st-${done(s) ? "delivered" : STOPS[s.id]!.back || held(s) ? "failed" : "out"}">${esc(stateWord(s))}</span>${icon("ui-chevron-right")}</button></li>`).join("")}</ul>` : `<p class="note">${esc(t("trr_empty"))}</p>`}`;
}
function detail(s: TrShipment): string {
  const x = STOPS[s.id]!, sealed = BOXES.boxes.get(s.id)?.seals.get(1), open = s.issues.find((i) => i.id === S.issue), locked = (WIDE.visits.find((v) => v.shipment === s.id)?.wrong ?? 0) >= SHIPPING.last_mile.code_tries;
  const head = `${backLink()}<h2>${esc(s.ref)}</h2><p>${esc(t(x.area))}${done(s) || x.back || held(s) ? "" : ` · ${esc(t("trr_round", { n: s.weights.length }))}`}</p><p class="state">${esc(stateWord(s))}</p>${note()}`;
  if (done(s) || x.back) return `${head}${S.msg ? noticeHtml(t, { level: "warning", text: S.msg, how: t("fd_ask_manager") }) : ""}<button class="primary" data-act="view:stops">${esc(t("trr_stops"))}</button>`;
  if (held(s)) return `${head}${noticeHtml(t, { level: "error", text: t("trr_held"), how: t("fd_ask_manager") })}`;
  if (!all(s)) return `${head}${noticeHtml(t, { level: "warning", text: t("trr_not_loaded"), fix: { act: "view:load", label: t("trr_load") } })}`;
  if (open) return `${head}<h3>${esc(t("trr_next"))}</h3><div class="mreasons" role="group" aria-label="${esc(t("trr_next"))}">${SHIPPING.exceptions[open.problem].map((n) => `<button class="secondary" data-act="next:${n}">${esc(nextWord(n))}</button>`).join("")}</div>`;
  if (S.failing) return `${head}<div class="mreasons" role="group" aria-label="${esc(t("trr_fail"))}">${AT_DOOR.map((p) => `<button class="secondary" data-act="fail:${p}">${esc(problemWord(p))}</button>`).join("")}</div>`;
  const due = x.cash && !x.paid ? `<section class="mcard" aria-label="${esc(t("trr_paid"))}"><p><strong>${esc(t("trr_due", { amount: C.money(x.cash) }))}</strong></p><button class="primary twide" data-act="cash">${esc(t("trr_paid"))}</button></section>` : x.cash ? `<p>${icon("ui-check")}${esc(t("trr_paid"))}: ${esc(C.money(x.cash))}</p>` : "";
  const ready = S.typed.length === 6 && !(x.cash && !x.paid) && (!sealed || Boolean(S.seal.trim()));
  if (locked) S.msg = t("trr_why_locked");
  return `${head}${S.msg ? noticeHtml(t, { level: "error", text: S.msg, field: "tCode", how: t(locked ? "fd_ask_manager" : "fd_type_again") }) : ""}${due}
    ${sealed ? `<label class="codebox">${esc(t("trr_seal", { n: 1 }))}<input id="tSeal" class="tlabel" aria-label="${esc(t("trr_seal", { n: 1 }))}" data-field="seal" value="${esc(S.seal)}" placeholder="SL-1234" autocomplete="off"></label><p class="hint">${esc(t("ad_sample"))}: ${esc(sealed)}</p>` : ""}
    <label class="codebox">${esc(t("trr_code"))}<input id="tCode" inputmode="numeric" maxlength="6" data-sensitive data-field="code" value="${esc(S.typed)}" autocomplete="off"></label>
    ${x.cash && !x.paid ? `<p class="note">${esc(t("trr_pay_first"))}</p>` : ""}<button class="primary" data-act="hand" ${ready && !locked ? "" : `disabled data-why="${esc(t(x.cash && !x.paid ? "trr_pay_first" : "trr_code"))}"`}>${esc(t("trr_hand"))}</button><p class="hint">${esc(t("ad_sample"))}: ${esc(x.code)}</p>
    <button class="secondary" data-act="failing">${esc(t("trr_fail"))}</button>`;
}

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "trace.rider", "Rider phone", { short_side: 390, touch: true, camera: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** A rider's phone has a touch screen or a keypad with no touch (catalog/devices.v1.json: the staff phone); the panel chooses. */
const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): today, loading, the stops and an open stop; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH[S.view], step: S.view === "home" ? undefined : S.view } : null),
    state: S, keys: ["view", "open"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "phone" });
}
const clear = (): void => { S.failing = false; S.issue = ""; S.msg = ""; S.ok = ""; S.typed = ""; S.seal = ""; S.label = ""; };
function back(): void { if (S.failing || S.issue) { S.failing = false; S.issue = ""; S.msg = ""; draw(); return; } clear(); if (TRAIL?.canBack()) TRAIL.back(); else { S.view = S.view === "stop" ? "stops" : "home"; S.open = ""; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  const turned = DM.touch() ? S.turn ?? "upright" : "upright";      // TURN UPDATE 76.8: the phone is tried both ways
  document.querySelector(".phone")?.setAttribute("data-turn", turned);
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: DM.touch() ? "phone.touch" : "phone.keypad", width: 390, height: 844 })));
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-trace")}</span><strong>${esc(t("trr_stops"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures); const j = stop();
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${S.view === "load" ? load() : S.view === "stops" ? stops() : S.view === "stop" && j && !GATE.limited ? detail(j) : home()}</div>${DSH.overlay()}`; }
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function act(a: string): void {
  if (GATE.act(a)) return;
  const i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1), s = stop();
  if (k === "view") { S.view = v === "load" ? "load" : v === "stops" ? "stops" : "home"; S.open = ""; clear(); }
  else if (k === "open") { const ok = !GATE.limited && Boolean(LTR.get(v)); S.open = ok ? v : ""; S.view = ok ? "stop" : "stops"; clear(); }
  else if (k === "back") { back(); return; }
  else if (k === "ad") { if (v.startsWith("why")) AD.why = !AD.why; else AD.reported = true; }
  else if (k === "sample") S.label = v;
  else if (k === "read") readLabel();
  else if (k === "cash" && s && all(s) && !STOPS[s.id]!.paid) { const x = STOPS[s.id]!; x.paid = true; LOG.emit("PaymentRecorded", { payment_id: newId(), sale_id: x.uid, method: "cash", amount: x.cash, status: "cash_received", currency: C.pack().currency }); }
  else if (k === "hand" && s) hand(s);
  else if (k === "failing") { S.failing = true; S.msg = ""; }
  else if (k === "fail" && s) { const p = AT_DOOR.find((y) => y === v); if (p) { const r = LTR.problem(s.id, p, ME); S.failing = false; S.issue = r.id ?? s.issues.find((y) => y.problem === p && y.ended === null)?.id ?? ""; } }
  else if (k === "next" && s) {
    const p = s.issues.find((y) => y.id === S.issue), n = p && SHIPPING.exceptions[p.problem].find((y) => y === v);
    if (p && n && LTR.choose(s.id, p.id, n).ok) {
      LOG.emit("ShipmentExceptionRaised", { shipment_id: STOPS[s.id]!.uid, exception: p.problem, next_step: n });
      if (n === "return_to_sender") STOPS[s.id]!.back = true;
      S.issue = ""; S.view = "stops"; S.open = "";
    }
  }
  draw();
}
/** Reading a label while loading: the parcel is on this round, not held back and not on board yet, or the phone says why. */
function readLabel(): void {
  const r = BOXES.read(S.label); S.msg = ""; S.ok = "";
  if (!r) { S.msg = t("trr_not_yours"); return; }
  if (LOADED(LTR.get(r.shipment)!, r.piece)) { S.ok = t("trr_loaded"); S.label = ""; return; }
  if (BOXES.heldNow(r.shipment, r.piece)) { S.msg = t("trr_held"); return; }   // a recalled parcel stays at the shop
  const s = LTR.get(r.shipment)!, w = BOXES.handOver(s.id, { pieces: [r.piece], from: "sender", to: "rider", method: "pin", proof_ok: true, t: now(), by: ME, ...(BOXES.boxes.get(s.id)?.seals.has(r.piece) ? { seals: { [r.piece]: BOXES.boxes.get(s.id)!.seals.get(r.piece)! } } : {}) });
  if (!w.ok) { S.msg = t("trr_not_yours"); return; }
  LTR.scan(s.id, { id: `r${++N}`, piece: r.piece, step: "out_for_delivery", t: now(), by: ME });
  LOG.emit("ShipmentScanned", { shipment_id: STOPS[s.id]!.uid, scan_id: newId(), piece: r.piece, step: "out_for_delivery" });
  S.label = ""; S.ok = left() && round().every((y) => all(y) || held(y)) ? t("trr_all_loaded") : t("trr_loaded");
}
function hand(s: TrShipment): void {
  const x = STOPS[s.id]!; if (x.cash && !x.paid) { S.msg = t("trr_pay_first"); return; }
  const r = WIDE.deliver(s.id, { pieces: s.weights.map((_, i) => i + 1), from: "rider", code: S.typed, by: ME }) as ReturnType<LiveTraceWide["deliver"]> & { differs?: number[] };
  if (!r.ok) { S.msg = r.why === "code_wrong" && r.left ? t("trr_why_code", { n: r.left }) : r.why === "code_locked" || r.why === "code_wrong" ? t("trr_why_locked") : r.why === "seal_unread" ? t("trr_why_seal") : t("trr_held"); S.typed = ""; return; }
  S.msg = r.differs?.length ? t("trr_seal_off", { n: r.differs[0]! }) : ""; S.typed = ""; S.seal = "";
  LOG.emit("ShipmentHandedOver", { shipment_id: x.uid, handover_id: newId(), from_role: "rider", to_role: "receiver", method: "code", seal: s.hands.at(-1)!.seal });
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(DM.touch() ? ["online", "country", "dark", "lang", "turn"] : ["online", "country", "dark", "lang"], S, W, C) + `<label><input type="checkbox" data-ctl="ads"${AD.on ? " checked" : ""}> <span>${esc(t("ad_sponsored"))} · ${esc(t("ad_sample"))}</span></label>` + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "home", "load", "not_yours", "held", "stops", "cash_due", "sealed", "wrong", "locked", "failing", "next", "delivered", "advert"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); S.view = "home"; S.open = ""; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); clear(); S.open = ""; AD.on = k === "advert"; const [a1, b1, c1, d1] = round() as [TrShipment, TrShipment, TrShipment, TrShipment];
      const on = (s: TrShipment): void => { s.weights.forEach((_, i) => { S.label = label(s, i + 1); readLabel(); }); S.ok = ""; S.msg = ""; };
      const at = (s: TrShipment): void => { on(s); S.view = "stop"; S.open = s.id; };
      if (k === "load" || k === "not_yours" || k === "held") { S.view = "load"; if (k !== "load") { S.label = k === "held" ? label(d1, 1) : "LT-9000 1/1"; readLabel(); } }
      else if (k === "stops") { on(b1); S.view = "stops"; }
      else if (k === "cash_due") at(a1);
      else if (k === "sealed") at(b1);
      else if (k === "wrong" || k === "locked") { at(c1); for (let n = k === "wrong" ? 1 : SHIPPING.last_mile.code_tries; n > 0; n--) { S.typed = "000000"; hand(c1); } }
      else if (k === "failing" || k === "next") { at(c1); S.failing = k === "failing"; if (k === "next") S.issue = LTR.problem(c1.id, "nobody_home", ME).id ?? ""; }
      else if (k === "delivered") { at(c1); S.typed = STOPS[c1.id]!.code; hand(c1); }
      else S.view = "home";
      draw(); }); panel(); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; if (el.dataset["field"] === "code") { S.typed = plain(el.value).replace(/\D/g, "").slice(0, 6); const pos = el.selectionStart; draw(); const n = document.querySelector<HTMLInputElement>('[data-field="code"]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } } });
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement, f = el.dataset["field"]; if (f !== "label" && f !== "seal") return; S[f] = el.value; const pos = el.selectionStart; draw(); const n = document.querySelector<HTMLInputElement>(`[data-field="${f}"]`); if (n) { n.focus(); n.setSelectionRange(pos, pos); } });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (c.dataset["ctl"] === "ads") { AD.on = c.checked; AD.why = false; AD.reported = false; draw(); return; }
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
