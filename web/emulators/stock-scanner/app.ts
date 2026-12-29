/** LynkStock handheld scanner (42 J build section 3): a rugged scanner with a trigger. Count (StockCounted), receive a supplier
 *  delivery (StockReceived) and adjust (StockAdjusted) by scanning, fully offline and queued; low and negative stock are shown
 *  with words, never by colour alone, and a negative level is a fact for the owner (the cloud flags it), never a block. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { qtyText } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import type { UserState } from "../../../ts/src/pos.js";
import { stockState } from "../../../ts/src/merchant.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, newId, panelChange, panelHtml, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { designedState, panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { StaffGate, StaffLock, deviceBanners, knowledgeFor, packDay, raiseLocal } from "../../../ts/src/devicekit.js";
import type { Line } from "../../../ts/src/notify.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { ScanSteps } from "../../../ts/src/scansteps.js";
import { Tracking } from "../../../ts/src/tracking.js";
import { REGISTER } from "../../../ts/src/tracking.generated.js";
import { watchNames } from "../../../ts/src/names.js";
/** MASTER UPDATE section 3: the scanner's own bell and banners (lines from the register, folded while offline). */
let LINES: Line[] = [];

declare const DATA: Build;
type Mode = "count" | "receive" | "adjust" | "move";
interface Item { id: string; name: string; barcode: string; level: number; reorder: number }
const S: PanelState & { mode: Mode; cur: string; qty: number; flash: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", mode: "count", cur: "", qty: 1, flash: "", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so every count, arrival and removal is tied to a
 *  person. 8642 is the sample duress PIN: the scanner looks the same but only counts and receives (no removals) while the alert
 *  leaves silently. Samples only: a real scanner keeps a slow salted hash in its encrypted database. */
const STAFF = new StaffLock([
  { person: "s1", name: "Aline", role: "stock_staff", pin: "2468", duress: "8642" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "stock-scanner", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); },
  raise: (kind, title) => { LINES = raiseLocal(LINES, kind, title, Date.now()); } });
const ITEMS: Item[] = ([["p_rice", "6001", 24, 10], ["p_sugar", "6002", 6, 8], ["p_oil", "6004", 2, 5], ["p_eggs", "6006", -1, 3], ["p_water", "6008", 36, 12], ["p_soap", "6011", 18, 6]] as const)
  .map(([name, barcode, lv, re]) => ({ id: newId(), name, barcode, level: lv * 1000, reorder: re * 1000 }));
/** Handheld scanning of steps (ts/src/scansteps.ts): orders, deliveries and repairs of the day, with sample labels. The customer's sample code is 4821. */
const TRK = new Tracking(REGISTER), LABELS: { code: string; kind: string; record: string }[] = [];
{
  const at = Date.now() / 1000 - 3600, ev = (type: string, payload: Record<string, unknown>): void => { TRK.apply({ type, payload, at }, "shop"); };
  for (const n of [2207, 2208, 2209]) { const o = newId(); ev("OrderSentToKitchen", { order_id: o, table_id: newId(), lines: [{ line_no: 0 }] }); if (n !== 2209) ev("KitchenItemReady", { order_id: o, line_no: 0 }); LABELS.push({ code: `ORD-${n}`, kind: "order", record: o }); }
  for (const n of [1041, 1042, 1043]) { const d = newId(); ev("DeliveryRequested", { delivery_id: d, order_id: newId(), own_rider: true, price: 0, currency: "USD" }); ev("DeliveryAccepted", { delivery_id: d }); LABELS.push({ code: `DLV-${n}`, kind: "delivery", record: d }); }
}
const ON_WAY: Line = { nid: "onway", kind: "tracking_delay", get title() { return t("trk_on_the_way"); }, at: Date.now() - 600_000, record: "DLV-1041", copy: { what: "tracking_code", value: "DLV-1041" } };
const SC = new ScanSteps({ track: TRK, steps: [{ kind: "delivery", step: "on_the_way" }, { kind: "delivery", step: "delivered" }, { kind: "order", step: "collected" }], find: (code) => LABELS.find((x) => x.code === code) ?? null, codeRight: (_r, code) => code === "4821",
  emit: (event, kind, record, _step, proof) => { const key = REGISTER.kinds.find((x) => x.id === kind)?.key ?? "id", payload = { [key]: record, ...(proof ? { proof } : {}) }; LOG.emit(event, payload); TRK.apply({ type: event, payload, at: Date.now() / 1000 }, "shop"); } });
/** Touch or buttons (DEVICE 48.17.14): the registered hardware version decides; a button scanner works by its keys alone. */
const DM = new DeviceMode(DEVICES, "handheld-scanner");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => { if (S.cur) { S.cur = ""; draw(); } else TRAIL?.back(); }, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
const item = (): Item | undefined => ITEMS.find((i) => i.id === S.cur);
const word = (i: Item): string => { const st = stockState(i.level, i.reorder); return st === "negative" ? t("negative_stock") : st === "low" ? t("low_stock") : ""; };

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.mode, title: shellTitle(), path: S.mode === "count" ? "/stock/counts/new" : S.mode === "receive" ? "/stock/arrivals/new" : S.mode === "move" ? "/tracking" : "/stock/removals/new" }), entries: (): Entry[] => [...(["count", "receive", "adjust", "move"] as Mode[]).map((m): Entry => ({ id: m, kind: "action", title: t(m === "move" ? "trk_scan" : m), act: `mode:${m}` })), ...ITEMS.map((x): Entry => ({ id: x.id, kind: "product", title: t(x.name), subtitle: x.barcode, keywords: [x.barcode], act: `pick:${x.id}` }))],
  account: () => sampleAccount(t, GATE.role() || "stock_staff", ["stock_staff", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { if (a.startsWith("ntf:")) { const nid = a.split(":")[2]; [...LINES, ON_WAY].forEach((l) => { if (l.nid === nid || a === "ntf:allread") { l.read = true; l.acknowledged = true; } }); return; } act(a); }, redraw: () => draw(),
  /** A goods delivery on its way: its tracking code may be taken from the top bar (NOTICE point 149). */
  lines: () => [...LINES, ON_WAY], knowledge: () => knowledgeFor(DATA.i18n, S.lang), packMade: () => packDay(C.locale()), crumbLabel: (p) => t(p === "/" ? "sample_shop" : p === "/stock" ? "stock" : S.mode === "move" ? "trk_scan" : S.mode),
});

function scan(): void {
  if (S.mode === "move") { const c = SC.chosen; if (!c) return; const l = LABELS.filter((x) => x.kind === c.kind), next = l.find((x) => !SC.done.includes(x.code)) ?? l[0]; if (next) SC.scan(next.code); blink(); draw(); return; }
  const i = ITEMS[Math.floor(Math.random() * ITEMS.length)]; if (!i) return;
  S.cur = i.id; S.qty = S.mode === "count" ? Math.max(Math.round(i.level / 1000), 0) : 1; S.flash = t("scanned", { name: t(i.name) });
  blink(); draw();
}
function blink(): void { const beam = document.querySelector(".window"); beam?.classList.add("on"); window.setTimeout(() => beam?.classList.remove("on"), 250); }
function save(): void {
  const i = item(); if (!i) return; const q = S.qty * 1000;
  if (S.mode === "count") { LOG.emit("StockCounted", { count_id: newId(), product_id: i.id, counted_milli: q, device_view_milli: i.level }); i.level = q; }
  else if (S.mode === "receive") { LOG.emit("StockReceived", { stock_receipt_id: newId(), lines: [{ product_id: i.id, quantity_milli: q }] }); i.level += q; }
  else { LOG.emit("StockAdjusted", { adjustment_id: newId(), product_id: i.id, delta_milli: -q, reason_code: "damaged" }); i.level -= q; }
  if (i.level < 0) LINES = raiseLocal(LINES, "stock_negative", t("s_negative", { name: t(i.name) }), Date.now(), i.id);
  else if (stockState(i.level, i.reorder) === "low") LINES = raiseLocal(LINES, "stock_low", t("s_low", { name: t(i.name) }), Date.now(), i.id);
  S.flash = t("saved"); S.cur = ""; draw();
}
function screen(): string {
  const i = item();
  const head = `<header class="shead"><span>${esc(t(S.mode === "count" ? "count" : S.mode === "receive" ? "receive" : S.mode === "move" ? "trk_scan" : "adjust"))}</span>${DSH.bar()}</header>${DSH.crumbs(true)}${deviceBanners(LINES, t, (id) => icon(id))}`;
  if (!GATE.open) return `<header class="shead"><span>${esc(t("stock"))}</span></header><div class="sbody">${GATE.view()}</div>`;   // the lock scrolls like every scanner screen
  const tabs = `${GATE.whoRow()}<nav class="smodes" data-order="fixed" data-why="numbered">${(GATE.limited ? ["count", "receive"] as Mode[] : ["count", "receive", "adjust", "move"] as Mode[]).map((m, n) => `<button data-act="mode:${m}" ${S.mode === m ? 'aria-current="true"' : ""}>F${n + 1} ${esc(t(m === "move" ? "trk_scan" : m))}</button>`).join("")}</nav>`;
  const waiting = !S.online && LOG.pending().count ? designedState("sync_pending", t, DATA.statePictures, S.dark, null) : "";   // designed state (41 B)
  const scan1 = S.mode === "move" ? SC.html({ t, esc, icon: (id) => icon(id), digits: (n) => new Intl.NumberFormat(C.locale()).format(n) }) : "";
  if (scan1 && SC.chosen) return `<header class="shead"><span>${esc(t("trk_scan"))}</span></header>${GATE.whoRow()}<div class="sbody">${waiting}${scan1}</div>`;   // while scanning, the answer takes the whole small screen; Change the step brings the rest back
  if (scan1) return `${head}${tabs}<div class="sbody" data-wait-area data-shape="list">${waiting}${scan1}</div>`;
  if (!i) return `${head}${tabs}<div class="sbody" data-wait-area data-shape="list">${waiting}<p class="big">${icon("ui-qr")}</p><p>${esc(t("scan"))}</p>${S.flash ? `<p class="ok">${esc(S.flash)}</p>` : ""}<ul class="slist">${ITEMS.map((x) => `<li><span>${esc(t(x.name))}</span><span>${qtyText(Math.abs(x.level))}${x.level < 0 ? " −" : ""}</span>${word(x) ? `<em>${esc(word(x))}</em>` : ""}</li>`).join("")}</ul></div>`;
  return `${head}${tabs}<div class="sbody" data-wait-area data-shape="list"><h2>${esc(t(i.name))}</h2><p class="code">${esc(i.barcode)}</p><p>${esc(t("in_stock", { n: qtyText(i.level) }))}${word(i) ? ` · <em>${esc(word(i))}</em>` : ""}</p>
    <div class="qty"><button data-act="minus" aria-label="−">${icon("ui-minus")}</button><output>${S.qty}</output><button data-act="plus" aria-label="+">${icon("ui-plus")}</button></div><button class="save" data-act="save">${esc(t("save"))}</button></div>`;
}
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A): the connect request, the disconnected and locked screens,
 *  practice mode, key tones and vibration, the hardware helper and the delivery menu. */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "stock.scanner", "Scanner", { short_side: 360, touch: true, keys: true, camera: true, speaker: true, hardware: ["scanner"] }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
function draw(): void { drawScreen(); KW.after($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): counting, receiving and removing are the scanner's places; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.mode, path: S.mode === "count" ? "/stock/counts/new" : S.mode === "receive" ? "/stock/arrivals/new" : S.mode === "move" ? "/tracking" : "/stock/removals/new" } : null),
    state: S, keys: ["mode"], draw: () => draw(), scroll: () => $("#screen"), device: "phone" });
}
function drawScreen(): void { const el = $("#screen"); if (!el) return; DEV.draw(el);
  const turned = DM.touch() ? S.turn ?? "upright" : "upright"; document.querySelector(".gun")?.setAttribute("data-turn", turned);   // TURN UPDATE 76.8: the touch version turns
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); el.classList.toggle("lowlit", DSH.pictures); applyRoot(el, W); el.innerHTML = screen() + DSH.overlay(); const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address(); }
function act(a: string): void {
  const [k = "", v = ""] = a.split(":");
  if (!GATE.open && k === "key") { if (/^\d$/.test(v)) GATE.act(`pin:${v}`); else if (v === "enter") GATE.act("pin:ok"); else if (v === "clear" || v === "back") GATE.act("pin:clear"); return; }   // the scanner's own keys type the PIN
  if (GATE.act(a)) return;
  if (GATE.limited && (v === "adjust" || v === "f3" || v === "move" || v === "f4")) return;                                   // the quiet duress view never removes stock
  if (SC.act(a)) { draw(); return; }
  if (k === "pick") { const x = ITEMS.find((i) => i.id === v); if (x) { S.cur = x.id; S.qty = 1; } }
  if (k === "mode") S.mode = (["count", "receive", "adjust", "move"] as Mode[]).find((m) => m === v) ?? "count";
  if (k === "key") { if (v === "enter") { if (S.mode === "move") SC.code(); else save(); draw(); return; } S.mode = v === "f2" ? "receive" : v === "f3" ? "adjust" : v === "f4" ? "move" : "count"; }
  if (k === "minus") S.qty = Math.max(0, S.qty - 1); if (k === "plus") S.qty += 1; if (k === "save") { save(); return; }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(DM.touch() ? ["online", "country", "dark", "lang", "turn"] : ["online", "country", "dark", "lang"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "list", "count", "receive", "adjust", "move", "move-step", "move-code", "move-refused"], (k) => {
    if (k === "lock_screen") { GATE.lockNow(); S.cur = ""; draw(); return; }
    if (k === "duress") { GATE.lockNow(); S.mode = "count"; S.cur = ""; draw(); return; }   // type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { if (k.startsWith("move")) { S.mode = "move"; SC.clear(); if (k === "move-step") { SC.choose("delivery", "on_the_way"); SC.scan("DLV-1041"); } else if (k !== "move") { SC.choose("order", "collected"); SC.scan(k === "move-code" ? "ORD-2207" : "ORD-2209"); } } else if (k === "list") S.cur = ""; else { S.mode = k as Mode; S.cur = ITEMS[3]!.id; S.qty = 1; } draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (SC.input(el.dataset["in"] ?? "", el.value)) { el.value = SC.typed; return; } DSH.input(el); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  $("#trigger").addEventListener("click", () => { if (GATE.open) scan(); });
  $("#panel").addEventListener("change", (e) => { if (DEV.change(e.target as HTMLElement)) { panel(); return; } if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); draw(); fitToWidth($("#rig"), S.turn === "sideways" && DM.touch() ? 600 : Number($("#rig").dataset["width"]) || 420); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (GATE.tick()) draw(); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 420);
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
