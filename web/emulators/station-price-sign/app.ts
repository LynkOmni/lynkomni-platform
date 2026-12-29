/** LynkStation price sign (build section 9; STATION UPDATE, master blueprint 88.4, emulator station.price_sign), on any TV with a browser or
 *  display board. It only follows the station: the price of each fuel and of charging, the same as at the till and the pumps from the same
 *  second, and how many pumps and chargers are free. Nobody taps it. The buttons beside it play what happens. The real engines are
 *  ts/src/stationlive.ts and stationcharge.ts. Sample data only. */
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, stateButtons } from "../../../ts/src/emulator.js";
import { turnDevice } from "../../../ts/src/turn.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import type { UserState } from "../../../ts/src/pos.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { LiveStation } from "../../../ts/src/stationlive.js";
import type { FuSetup } from "../../../ts/src/stationlive.js";
import type { FuGrade } from "../../../ts/src/station.js";
import { FuChargers } from "../../../ts/src/stationcharge.js";
import { FV_GRADE, fvPer } from "../../../ts/src/stationview.js";
import type { FvCtx } from "../../../ts/src/stationview.js";

declare const DATA: Build;
const S: PanelState & { ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: true, lang: "en", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <E extends HTMLElement>(sel: string): E => document.querySelector(sel) as E;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });

// ---- the real engines, with a sample station
const now = (): number => Math.floor(Date.now() / 1000), PUMPS = ["P1", "P2", "P3", "P4"], POINTS = ["E1", "E2"], FUELS = ["petrol", "diesel"] as const;
const decimals = (): number => { try { return new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
/** A price may have more decimals than money: 1.849. */
const price = (n: number): string => { const d = decimals(); try { return new Intl.NumberFormat(C.locale(), { style: "currency", currency: C.pack().currency, minimumFractionDigits: d, maximumFractionDigits: d + 3 }).format(n / 1000 / 10 ** d); } catch { return String(n / 1000 / 10 ** d); } };
const V: FvCtx = { t, icon: (id) => icon(id), money: (n) => C.money(n), price, num: (n) => String(n) };
/** Sample prices in the money of the country chosen, not a real station's. */
const unitMinor = (): number => (decimals() === 0 ? 1000 : 100 * 10 ** (decimals() - 2));
let P = null as unknown as LiveStation, EV = null as unknown as FuChargers, NO = 0;
const NOS: Record<string, number> = {};
function seed(): void {
  const u = unitMinor(), setup: FuSetup = { id: "S1", unit: "litre", currency: C.pack().currency, cash_step: 1, digits: 9, offset: 0, regulated: false, no_discount: false, pumps: PUMPS.map((id) => ({ id, mode: "attendant", nozzles: FUELS.map((grade, i) => ({ id: `${id}-${i + 1}`, grade, tank: `T${i + 1}`, meter: 0 })) })), prices: { petrol: 1849 * u, diesel: 1729 * u }, people: [{ id: "m1", role: "manager" }] };
  P = new LiveStation(setup, "sign", now); EV = new FuChargers(P, POINTS.map((id) => ({ id, most: 50_000 })), 100_000, { bands: [{ from_min: 0, to_min: 0, kwh: 420 * u }], minute: 0, start: 0, idle_minute: 0, idle_free_s: 900 }); NO = 0;
}
const freePumps = (): string[] => PUMPS.filter((id) => P.now_[id]!.state === "free" && !P.now_[id]!.held), freePoints = (): string[] => POINTS.filter((id) => !EV.on().some((c) => c.point === id));
const shut = (): boolean => PUMPS.every((id) => P.now_[id]!.state === "stopped");
/** A driver starts at the next free pump, or finishes and pays. */
function fills(): void { const id = freePumps()[0]; if (!id) return; NO += 1; NOS[id] = NO; P.authorise(id, "m1"); P.up(id, `${id}-1`, P.meters[`${id}-1`]!, NO); }
function leaves(): void { const id = PUMPS.find((x) => P.now_[x]!.state === "filling"); if (!id) return; const p = P.now_[id]!; P.down(id, p.from + 20_000, NOS[id] ?? NO); for (const f of P.unpaid(id)) P.pay(f.id, "cash", P.due(f), "m1"); }
const row = (name: string, n: number, unit: "litre" | "kwh"): string => { const per = fvPer({ ...V, price: () => "\u0000" }, n, unit).split("\u0000").map((x) => x.trim()).filter(Boolean).join(" "); return `<div><dt>${esc(name)}</dt><dd><bdi>${esc(price(n))}</bdi><small>${esc(per)}</small></dd></div>`; };
function signHtml(): string {
  const a = freePumps().length, b = freePoints().length, off = shut();
  return `<h2>${esc(t("fu_board"))}</h2><div class="pgrid"><dl>${FUELS.map((g: FuGrade) => row(t(FV_GRADE[g]!), P.shown(g).sign, "litre")).join("")}${row(t("fu_charge"), EV.plan.bands[0]!.kwh, "kwh")}</dl><section class="pfree" aria-live="polite">${off ? `<p class="stop">${icon("ui-warning")}<span>${esc(t("fu_board_stop"))}</span></p>`
    : `<p class="${a ? "" : "busy"}">${icon(a ? "ui-check" : "ui-clock")}<span>${esc(a ? t("fu_board_pumps", { n: a }) : t("fu_board_no_pump"))}</span></p><p class="${b ? "" : "busy"}">${icon(b ? "ui-bolt" : "ui-clock")}<span>${esc(b ? t("fu_board_points", { n: b }) : t("fu_board_no_point"))}</span></p>`}</section></div>`;
}
const DM = new DeviceMode(DEVICES, "queue-display");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => undefined, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "station.price_sign", "Price sign", { short_side: 1080, keys: true }, "tv"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
const KW = wireKit(KIT, { t, icon: (id, cls) => icon(id, cls), online: () => S.online, redraw: () => draw() });
let REFIT: (() => void) | undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tv"), screens: [$("#screen")], turn: S.turn, width: 724, sidewaysWidth: 460, shape: { width: 1920, height: 1080, device: "queue-display" } }, REFIT);
function draw(): void { drawScreen(); turnNow(); KW.after($("#screen")); }
function drawScreen(): void {
  const el = $("#screen"); DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.dataset["alone"] = ""; el.innerHTML = signHtml();
  const tl = $("#till"), off = shut(), b = (a: string, k: string, no = false): string => `<button type="button" data-act="${a}"${no ? " disabled" : ""}>${esc(t(k))}</button>`; applyRoot(tl, W);
  tl.innerHTML = `<h3>${esc(t("fu_play"))}</h3><div class="tbtns">${b("fill", "fu_play_fill", off || !freePumps().length)}${b("leave", "fu_play_leave", !PUMPS.some((id) => P.now_[id]!.state === "filling"))}${b("plug", "fu_play_plug", off || !freePoints().length)}${b("price", "fu_play_price")}${off ? b("on", "fu_go_on") : b("stop", "fu_stop_all")}</div>`;
}
function act(a: string): void {
  if (a === "fill") fills(); else if (a === "leave") leaves(); else if (a === "plug") { const id = freePoints()[0]; if (id) EV.start(id, { meter: 0, most: 50_000, seen: true }); }
  else if (a === "price") P.plan("petrol", P.live.petrol! + 30 * unitMinor(), now(), "m1"); else if (a === "stop") P.stop(null, ""); else if (a === "on") P.goOn("m1");
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["prices", "some_busy", "all_busy", "new_price", "stopped"], (k) => { seed(); if (k === "some_busy") { act("fill"); act("plug"); } if (k === "all_busy") { for (const _ of PUMPS) act("fill"); act("plug"); act("plug"); } if (k === "new_price") act("price"); if (k === "stopped") act("stop"); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  $("#panel").addEventListener("change", (e) => { const el = e.target as HTMLInputElement & HTMLSelectElement; if (DEV.change(el)) return; const was = S.country; if (panelChange(el, S, DATA)) panel(); if (S.country !== was) seed(); draw(); });
  document.addEventListener("keydown", (e) => { DEV.key(e); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); }, 400);
  REFIT = fitRig($("#rig"), 724); turnNow();
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
