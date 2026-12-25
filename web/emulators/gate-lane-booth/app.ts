/** LynkGate lane booth (build section 9; GATE UPDATE, master blueprint section 90, emulator gate.lane_booth). The person in the booth
 *  signs in with their own PIN, sees what waits at each lane, checks the plate or the ticket, takes the money, gives the change and
 *  opens the gate. When the answer is not "open", they write a reason and it is kept beside their name. The emergency opening needs no
 *  PIN and works from the lock screen too. The real engine is ts/src/gatelive.ts LiveGate; the barrier's own safety sensor always
 *  wins. Works with no connection: cash and tickets need none. Sample data only. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { alertNoteHtml } from "../../../ts/src/alertcard.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { gvAnswerHtml } from "../../../ts/src/gateanswer.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, plain, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { designedState, panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { LiveGate } from "../../../ts/src/gatelive.js";
import type { GtAnswer, GtRes } from "../../../ts/src/gatelive.js";
import { plainDigits, readUnits } from "../../../ts/src/freetools.js";
import { gvNotes, gvPassedHtml, gvTyped } from "../../../ts/src/gateview.js";

declare const DATA: Build & { brand: { body: string } };
type View = "lanes" | "lane" | "drawer";
const S: PanelState & { view: View; lane: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "lanes", lane: "", ticks: 0 };
/** What the person in the booth typed, and what the engine answered for the vehicle at the lane. */
const F = { plate: "", cls: "car", ticket: "", given: "", reason: "", count: "", msg: "", how: "", done: "", why: false, urgent: false, lost: false };
let AT: GtAnswer | null = null;
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person in the booth signs in with their own PIN, so every opening is theirs. 8642 is
 *  the sample duress PIN: the tablet looks the same but shows no lanes, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "g1", name: "Paul", role: "guard", pin: "1357", duress: "8642" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "gate-lane-booth", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engine, with a sample car park
const NAME: Record<string, string> = { g1: "Paul", m1: "Eric", o1: "Grace" };
const PEOPLE = STAFF.staff.map((p) => ({ id: p.person, role: p.role })), H = 3600;
let SHIFT = 0;                                                     // sample stays began earlier today
const now = (): number => Math.floor(Date.now() / 1000) + SHIFT;
const me = (): string => GATE.me()?.person ?? "";
let P = new LiveGate(PEOPLE, "sample", now), SITE = "", IN = "", OUT = "", KEPT = new Set<string>(), TICKET = "", CARDS: { id: string; at: number }[] = [];
const CLASSES = [["motorbike", "ga_c_motorbike"], ["car", "ga_c_car"], ["van", "ga_c_van"], ["bus", "ga_c_bus"], ["truck_2", "ga_c_truck"]] as const;
const PLATES = ["LK 204 A", "LK 317 B", "LK 588 C"];              // sample plates, in no country's own format
const decimals = (): number => { try { return new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
const money = (n: number): string => C.money(n), clock = (s: number): string => C.clock(s * 1000);
const drawer = (): string => P.drawers.find((d) => d.who === me() && d.closed === null)?.id ?? "";
const PATH = "/gate/booth";
function clear(): void { F.plate = ""; F.cls = "car"; F.ticket = ""; F.given = ""; F.reason = ""; F.count = ""; F.msg = ""; F.how = ""; F.why = false; F.lost = false; AT = null; }
function seed(): void {
  P = new LiveGate(PEOPLE, "sample", now); KEPT = new Set(); CARDS = []; clear(); F.done = ""; F.urgent = false;
  SITE = P.addSite({ name: "Sample", kind: "parking", currency: C.pack().currency, spaces: 40, exit_s: 900, parking: { free_s: 900, steps: [{ up_to_s: H, price: 200 }, { up_to_s: 3 * H, price: 500 }], block_s: H, block: 100, day_max: 1500 } }, "m1").id!;
  IN = P.addLane({ site: SITE, name: "1", dir: "in", types: ["plate", "qr", "manual"] }, "m1").id!; OUT = P.addLane({ site: SITE, name: "2", dir: "out", types: ["plate", "qr", "contactless", "manual"] }, "m1").id!;
  P.addAccount({ name: "Staff", kind: "allowed", site: SITE, plates: ["LK 900 Z"] }, "m1");
  const goIn = (plate: string, h: number): string => { SHIFT = -h * H; P.arrive(IN, { plate }); const r = P.open(IN, "g1"); P.through(r.id!, 1); return r.ticket ?? ""; };
  TICKET = goIn(PLATES[0]!, 5.5); goIn(PLATES[1]!, 2); SHIFT = 0;
  P.lookOut({ plate: PLATES[2]!, note: "sample" }, "m1");
}
const laneName = (id: string): string => { const l = P.lane(id)!; return t(l.dir === "in" ? "ga_lane_in" : "ga_lane_out", { n: l.name }); };
const wrote = (r: GtRes): void => { if (r.ok && r.id && !S.online) KEPT.add(r.id); };

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [{ id: "lanes", kind: "action", title: t("ga_lanes"), act: "view:lanes" }, ...(GATE.limited ? [] : [...P.lanes.map((l): Entry => ({ id: l.id, kind: "action", title: laneName(l.id), act: `lane:${l.id}` })), { id: "drawer", kind: "action", title: t("cash_in_drawer"), act: "view:drawer" } as Entry])],
  account: () => sampleAccount(t, GATE.role() || "guard", ["guard", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
/** The one opening that needs no PIN: it shows on the lock screen too, asks which lane, and writes down that it was used. */
function urgentHtml(): string {
  if (!F.urgent) return `<button class="secondary urgent" data-act="urgent:ask">${icon("ui-warning")}${esc(t("ga_urgent"))}</button>`;
  return `<div class="card" role="alertdialog" aria-labelledby="gUrg"><p id="gUrg"><strong>${esc(t("ga_urgent_which"))}</strong></p><div class="acts">${P.lanes.map((l) => `<button class="primary" data-act="urgent:${l.id}">${esc(laneName(l.id))}</button>`).join("")}<button class="secondary" data-act="urgent:no">${esc(t("cancel"))}</button></div></div>`;
}
const error = (field: string): string => (F.msg ? noticeHtml(t, { level: "error", text: F.msg, field, how: F.how }) : "");
function lanesView(): string {
  const list = GATE.limited ? [] : P.lanes, left = GATE.limited ? null : P.spacesLeft(SITE), rows = GATE.limited ? [] : [...P.passed].reverse().slice(0, 8);
  const who = (id: string | null): string => (id?.startsWith("gt") ? t("ga_ticket_is", { n: id.slice(2) }) : "");
  return `<h2>${esc(t("ga_lanes"))}</h2>${F.done ? noticeHtml(t, { level: "success", text: F.done }) : ""}
    <div class="cols">${list.length ? list.map((l) => `<section class="col" aria-labelledby="l_${l.id}"><h3 id="l_${l.id}">${esc(laneName(l.id))}</h3>${l.urgent ? alertNoteHtml(t, { word: "urgent", text: t("ga_urgent_on", { time: clock(l.urgent.t) }) }) : `<p class="sub">${esc(l.dir === "in" && left === 0 ? t("ga_w_full") : l.dir === "in" ? t("ga_spaces", { n: left ?? 0 }) : t("ga_ready"))}</p>`}<button class="primary" data-act="lane:${l.id}">${esc(t("ga_check"))}</button></section>`).join("") : `<p class="sub">${esc(t("ga_none"))}</p>`}</div>
    <div class="acts"><button class="secondary" data-act="view:drawer">${esc(drawer() ? t("ga_end") : t("ga_start"))}</button>${urgentHtml()}</div>
    <section class="card" aria-labelledby="c_l"><h3 id="c_l">${esc(t("ga_today"))}</h3>${rows.length ? rows.map((p) => gvPassedHtml(p, t, clock, money, who(p.who), p.by ? NAME[p.by] ?? "" : "", KEPT.has(p.id) ? chip("queued") : "")).join("") : `<p class="sub">${esc(t("ga_none"))}</p>`}</section><p class="sub">${esc(t("ga_rule"))}</p>`;
}
function laneView(): string {
  const l = P.lane(S.lane)!, head = `${backLink()}<h2>${esc(laneName(l.id))}</h2>`;
  if (l.urgent) return `${head}${alertNoteHtml(t, { word: "urgent", text: t("ga_urgent_on", { time: clock(l.urgent.t) }) })}${GATE.role() === "guard" ? `<p>${esc(t("fd_ask_manager"))}</p>` : `<div class="acts"><button class="primary" data-act="calm">${esc(t("ga_urgent_end"))}</button></div>`}`;
  const kinds = `<div class="acts" role="group" aria-label="${esc(t("ga_kind"))}">${CLASSES.map(([id, k]) => `<button class="secondary" data-act="cls:${id}" aria-pressed="${F.cls === id}">${esc(t(k))}</button>`).join("")}</div>`;
  const ask = `<section class="card" aria-labelledby="c_v"><h3 id="c_v">${esc(t("ga_here"))}</h3><div class="two"><label class="field" for="gPlate"><span>${esc(t("ga_plate"))}</span><input id="gPlate" data-field="plate" value="${esc(F.plate)}" placeholder="${PLATES[0]}" autocomplete="off" dir="ltr"></label>${l.dir === "out" ? `<label class="field" for="gTicket"><span>${esc(t("ppl_qu_check_label"))}</span><input id="gTicket" data-field="ticket" value="${esc(F.ticket)}" placeholder="${esc(TICKET.slice(2))}" inputmode="numeric" autocomplete="off"></label>` : ""}</div>${kinds}
    ${AT ? "" : `<div class="acts"><button class="primary" data-act="check">${esc(t("ga_check"))}</button>${l.dir === "out" ? `<button class="secondary" data-act="lost">${esc(t("ga_lost"))}</button>` : ""}</div>`}</section>`;
  if (!AT) return `${head}${ask}`;
  const stay = AT.who?.startsWith("gt") ? P.stays.find((q) => q.id === AT!.who) : undefined;
  return `${head}${ask}<section class="card" aria-live="polite">${gvAnswerHtml(AT, t, money)}${stay ? `<p class="sub">${esc(t("ga_ticket_is", { n: stay.id.slice(2) }))} · ${esc(t("ga_came", { time: clock(stay.came) }))}</p>` : ""}${AT.answer === "pay" ? payHtml() : ""}${AT.answer === "open" ? `<div class="acts"><button class="primary" data-act="open">${esc(t("ga_open"))}</button></div>` : whyHtml()}</section>`;
}
function payHtml(): string {
  if (CARDS.length) return `<p>${chip("sent")} ${esc(t("waiting_partner"))}</p>`;
  if (!drawer()) return `${noticeHtml(t, { level: "info", text: t("ga_need_drawer") })}<div class="acts"><button class="primary" data-act="view:drawer">${esc(t("ga_start"))}</button>${cardButton()}</div>`;
  const g = readUnits(F.given, decimals()), back = g !== null && g >= AT!.due ? g - AT!.due : null;
  return `${F.why ? "" : error("gGiven")}<div class="acts" role="group" aria-label="${esc(t("tendered"))}">${gvNotes(AT!.due).map((n) => `<button class="secondary" data-act="given:${n}" aria-pressed="${g === n}">${esc(money(n))}</button>`).join("")}</div>
    <label class="field" for="gGiven"><span>${esc(t("tendered"))}</span><input id="gGiven" data-field="given" value="${esc(F.given)}" placeholder="${esc(gvTyped(AT!.due, decimals()))}" inputmode="decimal" autocomplete="off"></label>
    <p class="back" id="gBack">${esc(back ? t("ga_give_back", { amount: money(back) }) : "")}</p><div class="acts"><button class="primary" data-act="cash">${esc(t("ga_take_cash"))}</button>${cardButton()}</div>`;
}
const cardButton = (): string => (S.online && C.methodOk("card", S.realUser) ? `<button class="secondary" data-act="card">${esc(t("method_card"))}</button>` : "");
function whyHtml(): string {
  if (CARDS.length) return "";                                       // the card's answer comes first
  const turn = `<button class="secondary" data-act="turned">${esc(t("ga_turned"))}</button>`;
  if (!F.why) return `<div class="acts"><button class="secondary" data-act="why">${esc(t("ga_open_why"))}</button>${turn}</div>`;
  return `${error("gReason")}<label class="field" for="gReason"><span>${esc(t("ga_reason"))}</span><input id="gReason" data-field="reason" value="${esc(F.reason)}" placeholder="${esc(t("ga_reason_hint"))}" autocomplete="off"></label><div class="acts"><button class="primary" data-act="open">${esc(t("ga_open"))}</button>${turn}</div>`;
}
/** Each person counts their own drawer at the start and at the end; the difference is shown, never hidden. */
function drawerView(): string {
  const d = drawer();
  return `${backLink()}<h2>${esc(t(d ? "ga_end" : "ga_start"))}</h2><section class="card">${error("gCount")}<label class="field" for="gCount"><span>${esc(t("ga_start_cash"))}</span><input id="gCount" data-field="count" value="${esc(F.count)}" placeholder="${esc(gvTyped(5000, decimals()))}" inputmode="decimal" autocomplete="off"></label><div class="acts"><button class="primary" data-act="count" data-saves>${esc(t(d ? "ga_end" : "ga_start"))}</button></div></section>`;
}
function toLanes(): void { clear(); S.view = "lanes"; S.lane = ""; }

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "gate.lane_booth", "Lane booth", { short_side: 768, touch: true, speaker: true, camera: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** The lane booth is a tablet with a touch screen, or with keys and no touch (catalog/devices.v1.json: the tablet); the panel chooses. */
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the lanes, one lane and the drawer; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH, step: S.view === "lanes" ? undefined : S.view } : null),
    state: S, keys: ["view", "lane"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function back(): void { if (TRAIL?.canBack()) { clear(); TRAIL.back(); } else { toLanes(); draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-gate")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}${urgentHtml()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${body()}</div>${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function body(): string {
  if (GATE.limited || (S.view === "lane" && !P.lane(S.lane))) { S.view = "lanes"; S.lane = ""; }
  return S.view === "lanes" ? lanesView() : S.view === "drawer" ? drawerView() : laneView();
}
const tell = (msg: string, how = ""): void => { F.msg = msg; F.how = how; };
function act(a: string): void {
  const [k = "", v = ""] = a.split(":");
  if (k === "urgent") {                                             // never asks for a PIN, signed in or not
    F.urgent = v === "ask"; if (v !== "ask" && v !== "no" && P.lane(v)) { P.urgent([v], "ambulance", GATE.open ? me() : null); if (S.lane === v) AT = null; }
    draw(); return;
  }
  if (GATE.act(a)) { if (!GATE.open) toLanes(); return; }
  if (k === "back") { back(); return; }
  if (GATE.limited) { draw(); return; }
  if (k !== "view") F.done = ""; tell("");
  if (k === "view") { const keep = S.lane; if (v === "drawer") { F.count = ""; S.view = "drawer"; S.lane = keep; } else toLanes(); }
  else if (k === "lane") { clear(); S.view = "lane"; S.lane = v; }
  else if (k === "cls") { F.cls = v; if (AT) look(); }
  else if (k === "check") { F.lost = false; look(); }
  else if (k === "lost") { F.lost = true; F.ticket = ""; F.plate = ""; look(); }
  else if (k === "given") F.given = gvTyped(Number(v), decimals());
  else if (k === "why") F.why = true;
  else if (k === "turned") { if (P.turnBack(S.lane, me()).ok) toLanes(); }
  else if (k === "calm") { P.endUrgent(S.lane, me()); }
  else if (k === "cash") cash();
  else if (k === "card") { const r = P.payHere(S.lane, "contactless", me()); if (r.ok) CARDS.push({ id: r.id!, at: Date.now() }); }
  else if (k === "count") countDrawer();
  else if (k === "open") open();
  draw();
}
function look(): void {
  const r = P.arrive(S.lane, { cls: F.cls, ...(F.plate.trim() ? { plate: F.plate } : {}), ...(F.ticket.trim() ? { ticket: `gt${plainDigits(F.ticket).replace(/\D/g, "")}` } : {}), ...(F.lost ? { lost: true } : {}) });
  AT = "answer" in r ? r : null; F.given = ""; F.why = false;
}
function cash(): void {
  const g = readUnits(F.given || gvTyped(AT?.due ?? 0, decimals()), decimals());
  if (g === null) { tell(t("ga_bad_amount"), t("fd_type_again")); return; }
  const r = P.payHere(S.lane, "cash", me(), g);
  if (!r.ok) { if (r.why === "not_enough") tell(t("ga_short"), t("fd_type_again")); return; }
  F.done = r.change ? t("ga_give_back", { amount: money(r.change) }) : ""; after();
}
/** Paid: when nothing else needs a look, the gate opens at once. */
function after(): void { if (AT && !AT.flags.length) open(); else if (AT) AT = { ...AT, due: 0, answer: "check" }; }
function open(): void {
  const r = P.open(S.lane, me(), F.reason);
  if (!r.ok) { F.why = true; tell(t(r.why === "needs_manager" ? "ga_need_manager" : "ga_need_reason"), t(r.why === "needs_manager" ? "fd_ask_manager" : "ga_need_how")); return; }
  wrote(r); P.through(r.id!, 1); const back = F.done; toLanes(); F.done = [t("ga_opened"), r.ticket ? t("ga_ticket_is", { n: r.ticket.slice(2) }) : "", back].filter(Boolean).join(" ");
}
function countDrawer(): void {
  const n = readUnits(F.count, decimals()); if (n === null) { tell(t("ga_bad_amount"), t("fd_type_again")); return; }
  const d = drawer(), lane = S.lane, at = AT;
  if (d) { const r = P.closeDrawer(d, n, me()); toLanes(); F.done = r.off ? t("ga_difference", { amount: money(r.off) }) : t("no_difference"); }
  else { P.openDrawer(SITE, me(), n); F.count = ""; if (lane && at) { S.view = "lane"; } else toLanes(); }
}
/** The card partner answers a moment later (a sample answer here); only that answer pays. */
function cards(): boolean {
  const due = CARDS.filter((c) => S.online && Date.now() - c.at > 1500); if (!due.length) return false; CARDS = CARDS.filter((c) => !due.includes(c));
  for (const c of due) { P.answered(c.id, true); F.done = ""; if (AT) after(); } return true;
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "lanes", "way_in", "way_out", "to_pay", "change", "too_little", "card_waiting", "lost_ticket", "no_ticket", "look_out", "no_reason", "opened", "drawer_start", "drawer_end", "emergency_ask", "emergency", "locked_emergency"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); toLanes(); draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    if (k === "locked_emergency") { GATE.lockNow(); toLanes(); act("urgent:ask"); return; }
    GATE.goAfterPin(() => { seed(); toLanes(); const paying = ["to_pay", "change", "too_little", "card_waiting", "opened"].includes(k);
      if (paying || k === "drawer_end") P.openDrawer(SITE, me(), 5000);
      if (k === "way_in") act(`lane:${IN}`);
      if (k === "look_out" || k === "no_reason") { act(`lane:${IN}`); F.plate = PLATES[2]!; act("check"); }
      if (paying || k === "way_out" || k === "lost_ticket" || k === "no_ticket") act(`lane:${OUT}`);
      if (paying) { F.plate = PLATES[0]!; act("check"); }
      if (k === "lost_ticket") act("lost"); if (k === "no_ticket") act("check");
      if (k === "change" || k === "opened") act("given:1000"); if (k === "too_little") { F.given = gvTyped(700, decimals()); act("cash"); }
      if (k === "opened") act("cash"); if (k === "card_waiting") act("card");
      if (k === "no_reason") { act("why"); act("open"); }
      if (k === "drawer_start" || k === "drawer_end") act("view:drawer");
      if (k === "emergency_ask") act("urgent:ask"); if (k === "emergency") act(`urgent:${IN}`);
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const f = el.dataset["field"] ?? "", v = plain(el.value).slice(0, 120);
    if (f === "plate" || f === "ticket") { F[f] = v; if (AT) { AT = null; const at = el.selectionStart; draw(); const n = document.getElementById(el.id) as HTMLInputElement | null; n?.focus(); n?.setSelectionRange(at, at); } }   // another plate: the old answer goes
    if (f === "reason" || f === "count" || f === "given") F[f] = v;
    if (f === "given" && AT) { const g = readUnits(v, decimals()), b = document.getElementById("gBack"); if (b) b.textContent = g !== null && g > AT.due ? t("ga_give_back", { amount: money(g - AT.due) }) : ""; } });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (S.online) KEPT.clear(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (cards() || GATE.tick()) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
