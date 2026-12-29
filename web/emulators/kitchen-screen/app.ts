/** LynkPOS kitchen screen (N1 restaurant mode, blueprint 44 I; 42 J added emulator): a wall-mounted display that shows each
 *  table order as the till sends it (OrderSentToKitchen), with a bump bar to mark items ready (KitchenItemReady). Works offline
 *  over the shop's network or LynkMesh; the plan decides how many screens a shop may run (billing FEATURES kitchen_screens). */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { qtyText } from "../../../ts/src/pos.js";
import type { UserState } from "../../../ts/src/pos.js";
import type { PosEntitlement } from "../../../ts/src/business.js";
import { kitchenOutput, restaurantLimits } from "../../../ts/src/restaurant.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, newId, panelChange, panelHtml, stateButtons } from "../../../ts/src/emulator.js";
import { turnDevice } from "../../../ts/src/turn.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { designedState, panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { StaffGate, StaffLock, deviceBanners, knowledgeFor, packDay, raiseLocal } from "../../../ts/src/devicekit.js";
import type { Line as Notice } from "../../../ts/src/notify.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { LiveOrderBoard, obNext, obStaffHtml } from "../../../ts/src/orderboard.js";
import type { ObWhat } from "../../../ts/src/orderboard.js";
import { fuPlace } from "../../../ts/src/stationplace.js";
import { sha256, shaHex, shaUtf8 } from "../../../ts/src/sha256.js";
import { watchNames } from "../../../ts/src/names.js";
/** MASTER UPDATE section 3: the kitchen screen's own bell and banners (lines from the register, folded while offline). */
let LINES: Notice[] = [];

declare const DATA: Build & { entitlements: Record<string, PosEntitlement> };
const TIERS = ["free", "plus", "pro", "max"] as const;
interface Line { lineNo: number; name: string; qty: number; mods: string; ready: boolean; guest: number; warn: string }
interface Ticket { id: string; table: string; collect?: string; /** At a fuel station (LynkStation): the pump it goes to. */ pump?: string; at: number; lines: Line[]; bumped: boolean }
const S: PanelState & { tickets: Ticket[]; sel: number; station: number; ticks: number } = { online: true, fail: false, type: "restaurant", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", tickets: [], sel: 0, station: 1, ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
/** The staff lock (owner rule 2026-11-24), optional here: the kitchen screen works with nobody signed in, and a cook may sign in with
 *  their own PIN so every item marked ready is tied to a person. 8642 is the sample duress PIN: the screen looks the same while the
 *  alert leaves silently. Samples only: a real screen keeps a slow salted hash in its encrypted database. */
const STAFF = new StaffLock([
  { person: "k1", name: "Musa", role: "kitchen_staff", pin: "3691", duress: "8642" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "kitchen-screen", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); },
  raise: (kind, title) => { LINES = raiseLocal(LINES, kind, title, Date.now()); } }, true);
const DISHES = [["p_soup", ""], ["p_chicken", "modifiers"], ["p_rice_plate", ""], ["p_juice", ""], ["p_bread", ""]] as const;
const lim = () => restaurantLimits(DATA.entitlements[S.tier] ?? {});
/** Orders to collect (build section 13): their number stands on the ticket instead of a table, and the order board on the wall follows
 *  what is tapped here. Marking every line ready calls the number; Collected takes it off the board. */
const BOARD = new LiveOrderBoard(); let LAST_NO = 16;
const obSay = (order: string, what: ObWhat, number?: string): void => { BOARD.take({ id: newId(), order, what, at: Date.now(), ...(number ? { number } : {}) }, Date.now()); };
/** Under the dish: the guest it is for, the choice, and what that guest must not have. */
const warned = (l: Line): string => (l.warn ? t("tb_warn", { x: t(l.warn === "milk" ? "tb_a_milk" : "tb_a_gluten") }) : "");
const under = (l: Line): string => [l.guest ? t("tb_guest", { n: l.guest }) : "", l.mods ? t(l.mods) : "", warned(l)].filter(Boolean).join(" · ");
const label = (tk: Ticket): string => tk.pump ? fuPlace(t, tk.pump) : tk.collect ?? t("table", { label: tk.table });
const open = (): Ticket[] => S.tickets.filter((x) => !x.bumped);

function incoming(table?: string, collect = false, pump?: string): void {
  const n = 1 + Math.floor(Math.random() * 3), lines: Line[] = [];
  for (let i = 0; i < n; i++) { const d = DISHES[Math.floor(Math.random() * DISHES.length)] ?? DISHES[0]; lines.push({ lineNo: i + 1, name: d[0], qty: 1 + Math.floor(Math.random() * 2), mods: d[1], ready: false, guest: collect ? 0 : 1 + Math.floor(Math.random() * 3), warn: "" }); }
  const soup = lines.find((l) => l.name === "p_soup"); if (soup && !collect) soup.warn = "milk";   // sample: this guest told the waiter what they must not have
  const tk: Ticket = { id: newId(), table: table ?? String(1 + Math.floor(Math.random() * 12)), at: Date.now(), lines, bumped: false };
  if (collect) { const n = obNext("A", LAST_NO, BOARD.taken(Date.now())); LAST_NO = n.count; tk.collect = n.number; obSay(tk.id, "placed", n.number); }
  if (pump) { tk.pump = pump; for (const l of tk.lines) { l.guest = 0; l.warn = ""; } }
  S.tickets.push(tk);
  LOG.emit("OrderSentToKitchen", { order_id: tk.id, table_id: newId(), lines: lines.map((l) => ({ line_no: l.lineNo, product_id: newId(), quantity_milli: l.qty * 1000, ...(under(l) ? { modifiers: under(l).slice(0, 300) } : {}) })) }, "device", "accepted");
  LOG.emit("KitchenTicketRouted", { order_id: tk.id, station: kitchenOutput(lim()), by_automation: "kitchen-routing" }, "server");
  draw();
}
const toCollect = () => BOARD.orders(Date.now()).filter((o) => o.state === "ready");
function ready(tk: Ticket, line?: Line): void {
  for (const l of line ? [line] : tk.lines) if (!l.ready) { l.ready = true; LOG.emit("KitchenItemReady", { order_id: tk.id, line_no: l.lineNo }); }
  if (!S.online) LINES = raiseLocal(LINES, "sync_retried", t("k_waiting"), Date.now());
  if (tk.lines.every((l) => l.ready)) { tk.bumped = true; if (tk.collect) obSay(tk.id, "ready"); }
  S.sel = Math.min(S.sel, Math.max(open().length - 1, 0)); draw();
}

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: kitchenOutput(lim()) === "screen" ? "kitchen" : "kitchen_printed", title: shellTitle(), path: "/pos/kitchen" }), entries: (): Entry[] => [...open().map((tk): Entry => ({ id: tk.id, kind: "order", title: label(tk), subtitle: tk.lines.map((x) => t(x.name)).join(", "), act: `focus:${tk.id}` })), { id: "ready", kind: "action", title: t("ready"), act: "bump:ready" }],
  account: () => sampleAccount(t, "cashier", ["cashier", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { if (a.startsWith("ntf:")) { const nid = a.split(":")[2]; LINES.forEach((l) => { if (l.nid === nid || a === "ntf:allread") { l.read = true; l.acknowledged = true; } }); return; } act(a); }, redraw: () => draw(), firstRun: true,
  lines: () => LINES, knowledge: () => knowledgeFor(DATA.i18n, S.lang), packMade: () => packDay(C.locale()), crumbLabel: (p) => t(p === "/" ? "sample_shop" : p === "/pos" ? "sell" : "kitchen_queue"),
});
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const mins = (ms: number): string => String(Math.max(0, Math.floor((Date.now() - ms) / 60000)));

function screen(): string {
  const l = lim();
  if (kitchenOutput(l) !== "screen") return `<div class="kempty"><h2>${esc(t("kitchen"))}</h2><p>${esc(t("printed_tickets"))}</p><pre class="kticket">${esc(open().slice(0, 2).map((tk) => `${label(tk)}\n${tk.lines.map((x) => `${x.qty} x ${t(x.name)}${under(x) ? `\n   ${under(x)}` : ""}`).join("\n")}`).join("\n\n") || t("all_ready"))}</pre></div>`;
  const screens = l.kitchenScreens === null ? "∞" : String(l.kitchenScreens);
  return `<header class="khead"><h1>${esc(t("kitchen_queue"))}</h1><span class="kst">${esc(t("kitchen"))} ${S.station}/${screens}</span>${DSH.bar()}</header>${DSH.crumbs(true)}${deviceBanners(LINES, t, (id) => icon(id))}${GATE.open ? GATE.whoRow() : GATE.view("dk-gate dk-scroll")}
    ${GATE.open && (toCollect().length || BOARD.undoable(Date.now())) ? `<section class="kcollect" aria-label="${esc(t("ob_ready"))}"><h2>${esc(t("ob_ready"))}</h2>${obStaffHtml(BOARD, Date.now(), t, "ready")}</section>` : ""}
    ${GATE.open ? `<div class="tickets" data-wait-area data-shape="list">${open().map((tk, i) => `<article class="ticket${i === S.sel ? " sel" : ""}${Date.now() - tk.at > 10 * 60000 ? " late" : ""}" aria-label="${esc(label(tk))}"><header><strong>${tk.collect ? `<bdi dir="ltr">${esc(tk.collect)}</bdi>` : esc(label(tk))}</strong><span>${esc(mins(tk.at))} min</span></header>
      <ul>${tk.lines.map((x) => `<li class="${x.ready ? "done" : ""}"><button data-act="line:${tk.id}:${x.lineNo}" ${x.ready ? "disabled" : ""}><span class="q">${x.qty}</span><span class="nm">${esc(t(x.name))}${x.guest || x.mods ? `<small>${esc([x.guest ? t("tb_guest", { n: x.guest }) : "", x.mods ? t(x.mods) : ""].filter(Boolean).join(" · "))}</small>` : ""}${x.warn ? `<small class="kwarn">${icon("status-failed")}${esc(warned(x))}</small>` : ""}</span>${x.ready ? chip("confirmed") : ""}</button></li>`).join("")}</ul>
      <button class="kready" data-act="all:${tk.id}">${esc(t("ready"))}</button></article>`).join("") || `<p class="kall">${esc(t("all_ready"))}</p>${designedState("empty", t, DATA.statePictures, S.dark, { label: t("help"), act: "dsh:help" })}`}</div>` : ""}`;
}
/** Touch or remote (DEVICE 48.17.14): a wall screen without touch works by the bump bar and a remote's arrows, OK and Back. */
const DM = new DeviceMode(DEVICES, "kitchen-screen");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => { DSH.act("dsh:close"); }, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A): the connect request, the disconnected and locked screens,
 *  practice mode, key tones and vibration, the hardware helper and the delivery menu. */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "pos.kitchen_screen", "Kitchen", { short_side: 800, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
let REFIT: (() => void) | undefined;
/** Turning (owner, 2026-11-26): Upright or Sideways from the panel; the body takes its turned shape and the screen its layout. */
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: $("#wall"), screens: [$("#screen")], turn: S.turn, width: 1000, sidewaysWidth: 600, shape: { width: 1280, height: 720, device: "kitchen-screen" } }, REFIT);
function draw(): void { drawScreen(); turnNow(); KW.after($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the kitchen screen is one place (/pos/kitchen); Lock clears the trail. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: "kitchen", path: "/pos/kitchen" } : null), state: S, keys: [], draw: () => draw(), device: "tablet" });
}
function drawScreen(): void { const el = $("#screen"); DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); el.classList.toggle("lowlit", DSH.pictures); applyRoot(el, W); el.innerHTML = screen() + DSH.overlay(); const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address(); }
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "plan", "country", "dark", "lang", "turn"], S, W, C, { tiers: TIERS }) + DEV.control();
  $("#panel").insertAdjacentHTML("afterbegin", `<p><button type="button" class="pill" data-act="incoming">+ ${esc(t("new_order_test"))}</button> <button type="button" class="pill" data-act="incoming:collect">+ ${esc(t("ob_new"))}: ${esc(t("ob_ready"))}</button></p>`);
  stateButtons($("#stateButtons"), ["signed_in", "lock_screen", "duress", "queue", "empty", "printed", "late", "to_collect", "to_pump"], (k) => {
    if (k === "lock_screen") { GATE.lockNow(); GATE.open = false; draw(); return; }
    if (k === "duress") { GATE.lockNow(); GATE.open = false; draw(); return; }   // type the sample duress PIN shown on the lock
    if (k === "signed_in") { GATE.goAfterPin(() => draw()); draw(); return; }   // the PIN is never skipped (owner, 2026-11-26)
    if (k === "to_collect") { if (S.tier === "free") S.tier = "plus"; for (let i = 0; i < 3; i++) incoming(undefined, true); for (const x of S.tickets.filter((y) => y.collect && !y.bumped).slice(0, 2)) ready(x); }
    if (k === "to_pump") { if (S.tier === "free") S.tier = "plus"; if (!S.tickets.some((x) => x.pump && !x.bumped)) { incoming(undefined, false, "P2"); incoming(undefined, false, "P5"); } S.tickets.sort((a, b) => (a.pump ? 0 : 1) - (b.pump ? 0 : 1)); }
    if (k === "empty") S.tickets = []; if (k === "printed") S.tier = "free"; if (k === "queue" || k === "late") { S.tier = S.tier === "free" ? "plus" : S.tier; if (!open().length) { incoming("4"); incoming("7"); } if (k === "late" && open()[0]) open()[0]!.at = Date.now() - 12 * 60000; } panel(); draw(); });
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
}
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  panel(); incoming("4"); incoming("7");
  document.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b) return;
    if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return;
    if (DEV.act(b.dataset["act"] ?? "")) return;
    if (DSH.act(b.dataset["act"] ?? "")) return;
    act(b.dataset["act"] ?? "");
  });
  document.addEventListener("input", (e) => { DSH.input(e.target as HTMLInputElement); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  $("#panel").addEventListener("change", (e) => { if (DEV.change(e.target as HTMLElement)) return; if (panelChange(e.target as HTMLSelectElement, S, DATA, { tiers: TIERS })) panel(); draw(); });
  window.setInterval(() => { S.ticks += 1; if (LOG.tick(S.online, false, S.ticks, () => undefined) || GATE.tick()) draw(); if (S.ticks % 75 === 0) draw(); }, 400);
  REFIT = fitRig($("#rig"), 1000); turnNow();
}
function act(act_: string): void {
  {
    const [k = "", a = "", c = ""] = act_.split(":");
    if (k !== "incoming" && GATE.act(act_)) return;                 // orders from the till always arrive; the rest waits for the PIN pad
    if (k === "focus") { const i = open().findIndex((x) => x.id === a); if (i >= 0) S.sel = i; draw(); return; }
    if (k === "ob" && c) {
      const tk1 = S.tickets.find((x) => x.id === c); obSay(c, a as ObWhat);
      if (a === "collected") LOG.emit("PickupHandedOver", { pickup_id: newId(), order_id: c, code_hash: shaHex(sha256(shaUtf8(c))) });
      if (a === "not_ready" && tk1) { tk1.bumped = false; for (const l of tk1.lines) l.ready = false; }
      draw(); return;
    }
    const tk = S.tickets.find((x) => x.id === a);
    if (k === "incoming") incoming(undefined, a === "collect");
    else if (k === "line" && tk) ready(tk, tk.lines.find((x) => x.lineNo === Number(c)));
    else if (k === "all" && tk) ready(tk);
    else if (k === "bump") { const o = open(); if (a === "prev") S.sel = Math.max(0, S.sel - 1); if (a === "next") S.sel = Math.min(o.length - 1, S.sel + 1); if (a === "ready" && o[S.sel]) { ready(o[S.sel]!); return; } if (a === "recall") { const last = [...S.tickets].reverse().find((x) => x.bumped); if (last) { last.bumped = false; if (last.collect) obSay(last.id, "not_ready"); for (const l of last.lines) l.ready = false; } } draw(); }
  }
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
