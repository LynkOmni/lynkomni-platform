/** LynkStation tanks and deliveries (build section 9; STATION UPDATE, master blueprint 88.6 and 88.9, emulator station.tanks). A manager or
 *  cashier signs in with their own PIN, sees what every tank holds, does the daily check and takes a tanker's delivery. Every page is
 *  ts/src/stationtankview.ts on the real rules of ts/src/stationstock.ts. Works with no connection. Sample data only. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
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
import { LiveStation } from "../../../ts/src/stationlive.js";
import type { FuSetup } from "../../../ts/src/stationlive.js";
import { FuTanks } from "../../../ts/src/stationstock.js";
import { FkDesk } from "../../../ts/src/stationtankview.js";
import type { FkCtx, FkView } from "../../../ts/src/stationtankview.js";

declare const DATA: Build & { brand: { body: string } };
const S: PanelState & { view: FkView; at: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "tanks", at: "", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person at the tanks signs in with their own PIN. 8642 is the sample duress PIN: the tablet
 *  looks the same but shows no tanks, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "m1", name: "Eric", role: "manager", pin: "1357", duress: "8642" },
  { person: "c1", name: "Paul", role: "cashier", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "station-tanks", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engines, with a sample station
const PEOPLE = STAFF.staff.map((p) => ({ id: p.person, role: p.role as "owner" | "manager" | "cashier" })), PATH = "/station/tanks", ONE_DAY = 86_400;
let SHIFT = 0;                                                     // the sample's earlier days
const now = (): number => Math.floor(Date.now() / 1000) + SHIFT;
const me = (): string => GATE.me()?.person ?? "";
const num = (n: number, places: number): string => new Intl.NumberFormat(C.locale(), { minimumFractionDigits: places === 3 ? 2 : places, maximumFractionDigits: places }).format(n / 10 ** places);
let P = null as unknown as LiveStation, DESK = null as unknown as FkDesk;
const CX: FkCtx = { t, icon: (id) => icon(id), money: (n) => C.money(n), price: (n) => C.money(n), num, locale: () => C.locale(), me, may: () => !GATE.limited, day: (s) => new Intl.DateTimeFormat(C.locale(), { day: "numeric", month: "long" }).format(new Date(s * 1000)),
  notice: (level, text, how = "", field = "") => { const more = field ? { field } : {}; const fixed = how || t("fd_type_again"); return level === "error" ? noticeHtml(t, { level, text, how: fixed, ...more }) : level === "warning" ? noticeHtml(t, { level, text, how: fixed, ...more }) : noticeHtml(t, { level, text, ...more }); } };
/** Three tanks: petrol in order, diesel nearly empty with a tanker on its way, and a third that loses a little every day. */
function seed(): void {
  const L = 1000, nz = (p: string, i: number, grade: "petrol" | "diesel", tank: string) => ({ id: `${p}-${i}`, grade, tank, meter: 0 });
  const setup: FuSetup = { id: "S1", unit: "litre", currency: C.pack().currency, cash_step: 1, digits: 9, offset: 0, regulated: false, no_discount: false, pumps: ["P1", "P2"].map((id) => ({ id, mode: "attendant", nozzles: [nz(id, 1, "petrol", "T1"), nz(id, 2, "diesel", "T2"), nz(id, 3, "petrol", "T3")] })), prices: { petrol: 1849, diesel: 1729 }, people: PEOPLE };
  SHIFT = -16 * ONE_DAY; P = new LiveStation(setup, "tanks", now);
  const k = new FuTanks(P, [{ id: "T1", grade: "petrol", size: 40_000 * L, level: 36_000 * L, factor: 1200, base: false, owner: "own" }, { id: "T2", grade: "diesel", size: 30_000 * L, level: 14_000 * L, factor: 840, base: false, owner: "own" }, { id: "T3", grade: "petrol", size: 20_000 * L, level: 17_600 * L, factor: 1200, base: false, owner: "own" }]);
  const sells: Record<string, number> = { "P1-1": 700, "P1-2": 550, "P2-3": 380 }, tankOf: Record<string, string> = { "P1-1": "T1", "P1-2": "T2", "P2-3": "T3" }; let no = 0;
  for (let d = 15; d >= 1; d--) { SHIFT = -d * ONE_DAY; for (const [z, q] of Object.entries(sells)) { const pump = z.slice(0, 2), m = P.meters[z]!; no += 1; P.authorise(pump, "c1"); P.up(pump, z, m, no); P.down(pump, m + q * L, no); for (const u of P.unpaid(pump)) P.pay(u.id, "cash", P.due(u), "c1"); const id = tankOf[z]!; k.closeDay(id, { qty: k.book(id) - (id === "T3" ? 11 + (d % 3) : (d % 2 ? 6 : -5)) * L, water: 0, tenths: 150 }, "c1"); } }
  SHIFT = 0; k.order("T1", "Horizon Fuels", [{ id: "C1", tank: "T2", noted: 12_000 * L, noted_tenths: 150 }, { id: "C2", tank: "T2", noted: 8_000 * L, noted_tenths: 150 }], "m1");
  DESK = new FkDesk(CX, k, (v, at) => { S.view = v; S.at = at; });
}
// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [{ id: "tanks", kind: "action", title: t("fu_tanks"), act: "view:tanks" }, ...(GATE.limited ? [] : DESK.k.tanks.map((x): Entry => ({ id: x.id, kind: "action", title: DESK.name(x.id), act: `fk:tank:${x.id}` })))],
  account: () => sampleAccount(t, GATE.role() || "cashier", ["cashier", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

function toTanks(): void { DESK.clear(); S.view = "tanks"; S.at = ""; }

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "station.tanks", "Station tanks", { short_side: 768, touch: true, speaker: true, camera: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** The station tanks page is a tablet with a touch screen, or with keys and no touch (catalog/devices.v1.json: the tablet); the panel chooses. */
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the tanks, one tank and one delivery; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH, step: S.view === "tanks" ? undefined : S.view } : null),
    state: S, keys: ["view", "at"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function back(): void { if (TRAIL?.canBack()) { DESK.clear(); TRAIL.back(); } else { toTanks(); draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-pos")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${body()}</div>${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function body(): string { if (GATE.limited) { S.view = "tanks"; S.at = ""; return `<h2>${esc(t("fu_tanks"))}</h2>`; } return DESK.html(S.view, S.at); }
function act(a: string): void {
  if (GATE.act(a)) { if (!GATE.open) toTanks(); return; }
  if (a === "back") { back(); return; }
  if (!GATE.limited) { if (a === "view:tanks") toTanks(); else DESK.act(a); }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "tanks", "tank", "tank_leak", "reading_saved", "wrong_reading", "please_check", "delivery", "delivery_checked", "delivery_refused", "unloading", "no_room", "delivery_done", "new_delivery"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); toTanks(); draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); toTanks(); const say = (id: string, n: number): void => DESK.input(id, String(n)), good = (c: string): void => { for (const q of ["water", "density", "colour"]) act(`fk:tick:T1:${c}:${q}`); act(`fk:good:T1:${c}`); }, book = (id: string): number => Math.floor(DESK.k.book(id) / 1000);
      if (k === "tank") act("fk:tank:T1"); if (k === "tank_leak") act("fk:tank:T3"); if (k === "reading_saved" || k === "please_check") { act("fk:tank:T1"); say("read", book("T1") - (k === "please_check" ? 480 : 4)); say("water", k === "please_check" ? 24 : 0); act("fk:day:T1"); } if (k === "wrong_reading") { act("fk:tank:T1"); say("read", 90_000); act("fk:day:T1"); }
      if (k.startsWith("delivery") || k === "unloading" || k === "no_room") act("fk:truck:T1"); if (["delivery_checked", "unloading", "no_room", "delivery_done"].includes(k)) good("C1"); if (k === "delivery_refused") { act("fk:tick:T1:C1:colour"); act("fk:bad:T1:C1"); }
      if (k === "no_room") { say("b_C1", 25_000); act("fk:begin:T1:C1"); } if (k === "unloading" || k === "delivery_done") { say("b_C1", book("T2")); act("fk:begin:T1:C1"); }
      if (k === "delivery_done") { const b = book("T2"); say("a_C1", b + 11_880); act("fk:end:T1:C1"); good("C2"); say("b_C2", b + 11_880); act("fk:begin:T1:C2"); say("a_C2", b + 19_876); act("fk:end:T1:C2"); act("fk:finish:T1"); }
      if (k === "new_delivery") act("fk:new");
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const f = el.dataset["fk"] ?? ""; if (f) DESK.input(f, plain(el.value).slice(0, 120)); });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    const was = S.country; if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (S.country !== was) { seed(); toTanks(); } if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (GATE.tick()) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
