/** LynkStation till (build section 9; STATION UPDATE, master blueprint section 88, emulator station.till). The cashier signs in with their
 *  own PIN, sees every pump and charger, lets a pump fill, takes the money first or afterwards, and sells fuel, a charge and things from the
 *  shop in one basket. A manager changes a price for the pumps, the till and the sign at once. The emergency stop is one tap, needs no PIN
 *  and works from the lock screen too. The real engines are ts/src/stationlive.ts, stationcharge.ts and stationbasket.ts with LynkPOS's own
 *  till (tilllive.ts). Works with no connection; only a card waits for its provider. The sample drivers fill by themselves. Sample data only. */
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
import { plainDigits, readUnits } from "../../../ts/src/freetools.js";
import { gvNotes, gvTyped } from "../../../ts/src/gateview.js";
import { LiveStation } from "../../../ts/src/stationlive.js";
import type { FuFill, FuRes, FuSetup } from "../../../ts/src/stationlive.js";
import { fuFarPrice, fuReadPrice, fuTyped } from "../../../ts/src/station.js";
import type { FuGrade } from "../../../ts/src/station.js";
import { FuChargers } from "../../../ts/src/stationcharge.js";
import { FuBasket } from "../../../ts/src/stationbasket.js";
import { LiveTill } from "../../../ts/src/tilllive.js";
import type { TlRes, TlSale, TlShop } from "../../../ts/src/tilllive.js";
import { FV_GRADE, FV_WHY, fvChargeLook, fvChargeTile, fvFill, fvPer, fvPumpLook, fvPumpTile, fvQty, fvState } from "../../../ts/src/stationview.js";
import type { FvCtx } from "../../../ts/src/stationview.js";

declare const DATA: Build & { brand: { body: string } };
type View = "yard" | "pump" | "charger" | "basket" | "prices";
const S: PanelState & { view: View; at: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "yard", at: "", ticks: 0 };
/** What the cashier typed, and what the till says back. */
const F = { money: "", grade: "petrol" as FuGrade, price: "", given: "", msg: "", how: "", done: "", first: false, sure: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person at the till signs in with their own PIN. 8642 is the sample duress PIN: the till looks
 *  the same but shows no pumps, while the alert leaves silently. The emergency stop never asks for one. Samples only. */
const STAFF = new StaffLock([
  { person: "m1", name: "Eric", role: "manager", pin: "1357", duress: "8642" },
  { person: "c1", name: "Paul", role: "cashier", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "station-till", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engines, with a sample station
const PEOPLE = STAFF.staff.map((p) => ({ id: p.person, role: p.role as "owner" | "manager" | "cashier" })), PATH = "/station", H = 3600;
let SHIFT = 0;                                                     // sample charges began earlier today
const now = (): number => Math.floor(Date.now() / 1000) + SHIFT;
const me = (): string => GATE.me()?.person ?? "";
const decimals = (): number => { try { return new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
const money = (n: number): string => C.money(n), clock = (s: number): string => C.clock(s * 1000);
const num = (n: number, places: number): string => new Intl.NumberFormat(C.locale(), { minimumFractionDigits: places === 3 ? 2 : 0, maximumFractionDigits: places }).format(n / 10 ** places);
/** A price may have more decimals than money: 1.849. */
const price = (n: number): string => { const d = decimals(); try { return new Intl.NumberFormat(C.locale(), { style: "currency", currency: C.pack().currency, minimumFractionDigits: d, maximumFractionDigits: d + 3 }).format(n / 1000 / 10 ** d); } catch { return String(n / 1000 / 10 ** d); } };
const V: FvCtx = { t, icon, money, price, num };
/** Sample prices in the money of the country chosen, not a real station's. */
const unitMinor = (): number => (decimals() === 0 ? 1000 : 100 * 10 ** (decimals() - 2));
const PUMPS = ["P1", "P2", "P3", "P4"], POINTS = ["E1", "E2"], GOODS = [["coffee", 250], ["wash", 1200], ["water", 120], ["beer", 230]] as const;
let P = null as unknown as LiveStation, EV = null as unknown as FuChargers, TILL = null as unknown as LiveTill, B = null as unknown as FuBasket, SALE = "", CARDS: { sale: string; pay: string; at: number }[] = [], FILLING = new Map<string, { nozzle: string; want: number; no: number }>(), METER: Record<string, number> = {}, NO = 0;
const shop = (): TlShop => ({ labels: [], id: "S1", currency: C.pack().currency, cash_step: 1, taxes: { included: true, bp: {} }, offers: [], offset_min: 0, people: PEOPLE, items: [{ sku: "fuel_petrol", name: "" }, { sku: "fuel_diesel", name: "" }, { sku: "charge", name: "" }, ...GOODS.map(([sku]) => ({ sku, name: "", ...(sku === "beer" ? { age: 18 } : {}) }))], prices: GOODS.map(([sku, n]) => ({ sku, price: Math.round((n * unitMinor()) / 100), from: 0 })) });
function clear(): void { Object.assign(F, { money: "", price: "", given: "", msg: "", how: "", first: false, sure: 0 }); }
function seed(): void {
  const u = unitMinor(), setup: FuSetup = { id: "S1", unit: "litre", currency: C.pack().currency, cash_step: 1, digits: 9, offset: 0, regulated: false, no_discount: false, pumps: PUMPS.map((id) => ({ id, mode: "attendant", nozzles: [{ id: `${id}-1`, grade: "petrol", tank: "T1", meter: 41_250_000 }, { id: `${id}-2`, grade: "diesel", tank: "T2", meter: 18_400_000 }] })), prices: { petrol: 1849 * u, diesel: 1729 * u }, people: PEOPLE };
  P = new LiveStation(setup, "till", now); EV = new FuChargers(P, POINTS.map((id) => ({ id, most: 50_000 })), 60_000, { bands: [{ from_min: 0, to_min: 0, kwh: 420 * u }], minute: 0, start: 0, idle_minute: 100 * u, idle_free_s: 900 });
  TILL = new LiveTill(shop(), "K1", now); B = new FuBasket(P, TILL, { petrol: "fuel_petrol", diesel: "fuel_diesel" }, { unit: 1, money: 100 }, ["water", "beer"], { chargers: EV, sku: "charge" }); SALE = ""; CARDS = []; FILLING = new Map(); METER = {}; NO = 0; clear(); F.done = "";
  SHIFT = -H / 2; EV.start("E1", { meter: 120_000, most: 50_000, seen: true }); SHIFT = -300; EV.meter("E1", 138_400); filled("P2", "petrol", 32_400); SHIFT = 0; METER["E1"] = 138_400;
}
const nozzleOf = (pump: string, g: FuGrade): string => `${pump}-${g === "petrol" ? 1 : 2}`;
/** A sample driver who has finished. */
function filled(pump: string, g: FuGrade, qty: number): void { const nz = nozzleOf(pump, g), m = P.meters[nz]!; NO += 1; P.authorise(pump, "c1"); P.up(pump, nz, m, NO); P.down(pump, m + qty, NO); }
/** The sample driver at a pump that may fill: lifts the nozzle, fills, and stops at the paid amount or when the tank is full. */
function drivers(): boolean {
  let any = false;
  for (const id of PUMPS) {
    const p = P.now_[id]!, d = FILLING.get(id);
    if (!d && p.held && p.state === "free") { const g = p.need?.grade ?? (id === "P3" ? "diesel" : "petrol"), nz = nozzleOf(id, g); NO += 1; FILLING.set(id, { nozzle: nz, want: 28_730, no: NO }); P.up(id, nz, P.meters[nz]!, NO); any = true; }
    else if (d) { if (p.state === "stopped") { P.down(id, p.from + p.qty, d.no); FILLING.delete(id); any = true; continue; } const left = P.mayGive(id), room = Math.min(d.want - p.qty, left ?? Infinity), give = Math.min(2_730, room); if (give > 0) P.flow(id, p.from + p.qty + give); if (room - give <= 0) { P.down(id, p.from + p.qty, d.no); FILLING.delete(id); } any = true; }
  }
  for (const c of EV.on()) if (c.watts) { const wh = (METER[c.point] ?? c.readings.at(-1)![1]) + Math.ceil(c.watts / 1500); METER[c.point] = wh; if (S.ticks % 5 === 0) { EV.meter(c.point, wh); any = true; } }
  return any;
}
const wh = (id: string): number => { const c = EV.list.filter((x) => x.point === id).at(-1); return c ? (c.state === "done" || c.state === "idle" ? c.readings.at(-1)![1] : METER[id] ?? c.readings.at(-1)![1]) - c.readings[0]![1] : 0; };
const chargeAt = (id: string) => EV.list.filter((x) => x.point === id).at(-1);
const sale = (): TlSale | null => TILL.sale(SALE);
const inBasket = (fill: string): boolean => B.has(fill);
/** The open basket, or a new one. A person's first sale opens the drawer of their shift. */
function basket(): string { const s = sale(); if (s && (s.state === "open" || s.state === "paying")) return SALE; if (!TILL.shift()) TILL.start(me(), 0); SALE = TILL.open(me()).id ?? ""; return SALE; }
// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [{ id: "yard", kind: "action", title: t("fu_yard"), act: "view:yard" }, ...(GATE.limited ? [] : [...PUMPS.map((id, i): Entry => ({ id, kind: "action", title: t("fu_pump", { n: i + 1 }), act: `pump:${id}` })), { id: "basket", kind: "action", title: t("fu_basket"), act: "view:basket" } as Entry, { id: "prices", kind: "action", title: t("fu_prices"), act: "view:prices" } as Entry])],
  account: () => sampleAccount(t, GATE.role() || "cashier", ["cashier", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
/** One tap, always there, never behind a PIN. */
const stopped = (): number => { const all = PUMPS.every((id) => P.now_[id]!.state === "stopped") && EV.halted; return all ? P.stops.at(-1)?.t ?? 0 : 0; };
const stopBar = (): string => `<div class="foot">${stopped() ? noticeHtml(t, { level: "warning", text: t("fu_stopped_since", { time: clock(stopped()) }), ...(GATE.open && GATE.role() !== "cashier" ? { fix: { act: "goon", label: t("fu_go_on") } } : { how: t("fd_ask_manager") }) }) : `<button class="stopall" data-act="stopall">${icon("ui-warning")}${esc(t("fu_stop_all"))}</button>`}</div>`;
const error = (field = ""): string => (F.msg ? noticeHtml(t, { level: "error", text: F.msg, ...(field ? { field } : {}), how: F.how || t("fd_type_again") }) : "");
const done = (): string => (F.done ? noticeHtml(t, { level: "success", text: F.done }) : "");
const lines = (): number => { const s = sale(); return s && s.state !== "done" ? s.lines.length : 0; };
function yardView(): string {
  if (GATE.limited) return `<h2>${esc(t("fu_yard"))}</h2>`;
  return `<h2>${esc(t("fu_yard"))}</h2>${done()}<div class="fv-yard">${PUMPS.map((id, i) => fvPumpTile(V, P, id, i + 1, `pump:${id}`)).join("")}${POINTS.map((id, i) => { const c = chargeAt(id); return fvChargeTile(V, c, wh(id), c ? EV.due(c) : 0, i + 1, `charger:${id}`, EV.halted); }).join("")}</div>
    <div class="acts"><button class="primary" data-act="view:basket">${icon("ui-cart")} ${esc(t("fu_basket"))}${lines() ? ` (${lines()})` : ""}</button><button class="secondary" data-act="view:prices">${esc(t("fu_prices"))}</button></div>`;
}
const fillRow = (f: FuFill): string => `<div class="row">${fvFill(V, P, f)}<div class="acts">${inBasket(f.id) ? `<button class="secondary" data-act="view:basket">${esc(t("fu_in_basket"))}</button>` : `<button class="primary" data-act="add:${esc(f.id)}">${esc(t("fu_into_basket"))}</button><button class="secondary" data-act="off:${esc(f.id)}">${esc(t("fu_drive_off"))}</button>`}</div></div>`;
function pumpView(): string {
  const id = S.at, p = P.now_[id]!, n = PUMPS.indexOf(id) + 1, unpaid = P.unpaid(id), back = P.fills.filter((f) => f.pump === id && f.back?.state === "due"), free = p.state === "free" && !p.held && !p.need, d = decimals();
  const run = p.state === "filling" ? `<p class="due"><bdi>${esc(money(P.running(id)))}</bdi></p><p class="sub">${esc(fvQty(V, p.qty, P.s.unit))}</p>` : p.need ? `<p>${esc(t("fu_prepay_ok", { amount: money(p.need.money) }))}</p>` : "";
  const grades = `<div class="acts" role="group" aria-label="${esc(t("fu_which_fuel"))}">${(["petrol", "diesel"] as const).map((g) => `<button class="secondary" data-act="grade:${g}" aria-pressed="${F.grade === g}">${esc(t(FV_GRADE[g]!))} · <bdi>${esc(fvPer(V, p.price[g]!, P.s.unit))}</bdi></button>`).join("")}</div>`;
  const pay = !F.first ? "" : `<section class="card" aria-labelledby="c_p"><h3 id="c_p">${esc(t("fu_prepay_much"))}</h3>${error("sMoney")}${grades}<div class="acts" role="group" aria-label="${esc(t("fu_prepay_much"))}">${[1000, 2000, 5000].map((x) => (x * unitMinor()) / 100).map((x) => `<button class="secondary" data-act="much:${x}" aria-pressed="${readUnits(F.money, d) === x}">${esc(money(x))}</button>`).join("")}</div><label class="field" for="sMoney"><span>${esc(t("tendered"))}</span><input id="sMoney" data-field="money" value="${esc(F.money)}" placeholder="${esc(gvTyped(20 * unitMinor(), d))}" inputmode="decimal" autocomplete="off"></label><div class="acts"><button class="primary" data-act="first">${esc(t("ga_take_cash"))}</button></div></section>`;
  return `${backLink()}<h2>${esc(t("fu_pump", { n }))}</h2>${done()}<section class="card" aria-live="polite">${fvState(V, fvPumpLook(P, id))}${run}${free ? `${F.first ? "" : error()}<div class="acts"><button class="primary" data-act="let">${esc(t("fu_let"))}</button><button class="secondary" data-act="ask">${esc(t("fu_prepay"))}</button></div>` : p.state === "filling" || p.held ? `<div class="acts"><button class="secondary" data-act="stopone">${esc(t("fu_stop_pump"))}</button></div>` : p.state === "stopped" && !stopped() ? (GATE.role() === "cashier" ? `<p>${esc(t("fd_ask_manager"))}</p>` : `<div class="acts"><button class="primary" data-act="goone">${esc(t("fu_let"))}</button></div>`) : ""}</section>${free ? pay : ""}
    ${back.map((f) => `<section class="card"><div class="row">${fvFill(V, P, f)}<div class="acts"><button class="primary" data-act="back_:${esc(f.id)}">${esc(t("fu_give_back", { amount: money(f.back!.amount) }))}</button></div></div></section>`).join("")}${unpaid.length ? `<section class="card" aria-labelledby="c_u"><h3 id="c_u">${esc(t("fu_s_to_pay"))}</h3>${unpaid.map(fillRow).join("")}</section>` : ""}`;
}
function chargerView(): string {
  const id = S.at, c = chargeAt(id), n = POINTS.indexOf(id) + 1, due = c ? EV.due(c) : 0, on = c && c.state !== "done";
  const body = !c || (!on && due <= 0) ? `<p class="sub">${esc(fvPer(V, EV.plan.bands[0]!.kwh, "kwh"))}</p>` : `<p class="due"><bdi>${esc(c.bill ? money(c.bill.total) : fvQty(V, wh(id), "kwh"))}</bdi></p>${c.bill ? `<p class="sub">${esc(fvQty(V, wh(id), "kwh"))} · ${esc(fvPer(V, c.plan.bands[0]!.kwh, "kwh"))}</p>` : ""}<div class="acts">${c.state === "charging" || c.state === "waiting_power" ? `<button class="secondary" data-act="endc">${esc(t("fu_end_charge"))}</button>` : c.state === "idle" ? `<button class="primary" data-act="leftc">${esc(t("fu_car_left"))}</button>` : c.state === "done" ? (inBasket(c.id) ? `<button class="secondary" data-act="view:basket">${esc(t("fu_in_basket"))}</button>` : `<button class="primary" data-act="addc:${esc(c.id)}">${esc(t("fu_into_basket"))}</button>`) : ""}</div>`;
  return `${backLink()}<h2>${esc(t("fu_charger", { n }))}</h2>${done()}<section class="card" aria-live="polite">${error()}${fvState(V, fvChargeLook(c, due, EV.halted))}${body}</section>`;
}
const itemName = (sku: string): string => t(sku === "fuel_petrol" ? "fu_g_petrol" : sku === "fuel_diesel" ? "fu_g_diesel" : sku === "charge" ? "fu_charge" : sku === "coffee" ? "fu_i_coffee" : sku === "wash" ? "fu_i_wash" : sku === "water" ? "fu_i_water" : "fu_i_beer");
function basketView(): string {
  const s = sale(), open = !!s && s.state === "open", waits = CARDS.some((c) => c.sale === SALE), total = s && s.lines.length ? TILL.total(SALE) : null, age = open ? TILL.ageNeeded(SALE) : 0, due = total && s!.state !== "done" ? (waits ? CARDS.filter((c) => c.sale === SALE).reduce((n, c) => n + s!.pays.find((p) => p.id === c.pay)!.amount, 0) : TILL.due(SALE)) : 0, d = decimals(), g = readUnits(F.given, d);
  const list = s && s.state !== "done" && s.lines.length ? `<ul class="lines">${s.lines.map((l, i) => `<li><span>${esc(itemName(l.sku))}${l.qty > 1000 ? ` × ${l.qty / 1000}` : ""}</span><span class="acts"><bdi>${esc(money(total!.lines[i]!.net))}</bdi>${open ? `<button class="secondary" data-act="less:${esc(l.id)}" aria-label="${esc(`${t("fu_take_off")}: ${itemName(l.sku)}`)}">${icon("ui-minus")}</button>` : ""}</span></li>`).join("")}</ul><p class="due"><bdi>${esc(money(due))}</bdi></p>` : `<p class="sub">${esc(t("fu_basket_none"))}</p>`;
  const pay = !due ? "" : waits ? `<p>${chip("sent")} ${esc(t("waiting_partner"))}</p>` : age ? `${noticeHtml(t, { level: "info", text: t("fu_age", { n: age }) })}<div class="acts"><button class="primary" data-act="age:looked_older">${esc(t("fu_age_ok"))}</button><button class="secondary" data-act="age:refused">${esc(t("fu_age_no"))}</button></div>` : `${error("sGiven")}<div class="acts" role="group" aria-label="${esc(t("tendered"))}">${gvNotes(due).map((n) => `<button class="secondary" data-act="given:${n}" aria-pressed="${g === n}">${esc(money(n))}</button>`).join("")}</div>
    <label class="field" for="sGiven"><span>${esc(t("tendered"))}</span><input id="sGiven" data-field="given" value="${esc(F.given)}" placeholder="${esc(gvTyped(due, d))}" inputmode="decimal" autocomplete="off"></label><p class="back" id="sBack">${esc(g !== null && g > due ? t("ga_give_back", { amount: money(g - due) }) : "")}</p><div class="acts"><button class="primary" data-act="cash">${esc(t("ga_take_cash"))}</button>${S.online && C.methodOk("card", S.realUser) ? `<button class="secondary" data-act="card">${esc(t("method_card"))}</button>` : ""}</div>`;
  const ready = [...P.unpaid().filter((f) => !inBasket(f.id)).map((f) => ({ act: `add:${f.id}`, name: `${t("fu_pump", { n: PUMPS.indexOf(f.pump) + 1 })} · ${money(f.amount)}` })), ...EV.list.filter((c) => c.state === "done" && EV.due(c) > 0 && !inBasket(c.id)).map((c) => ({ act: `addc:${c.id}`, name: `${t("fu_charger", { n: POINTS.indexOf(c.point) + 1 })} · ${money(EV.due(c))}` }))];
  const add = waits || (s && s.state === "paying") ? "" : `${ready.length ? `<section class="card" aria-labelledby="c_r"><h3 id="c_r">${esc(t("fu_s_to_pay"))}</h3><div class="acts">${ready.map((r) => `<button class="secondary" data-act="${esc(r.act)}">${icon("ui-plus")} ${esc(r.name)}</button>`).join("")}</div></section>` : ""}<section class="card" aria-labelledby="c_s"><h3 id="c_s">${esc(t("fu_shop"))}</h3><div class="acts">${GOODS.map(([sku]) => `<button class="secondary" data-act="item:${sku}">${esc(itemName(sku))} · <bdi>${esc(money(TILL.shop.prices.find((x) => x.sku === sku)!.price))}</bdi></button>`).join("")}</div></section>`;
  return `${backLink()}<h2>${esc(t("fu_basket"))}</h2>${done()}<section class="card">${list}${pay}</section>${add}`;
}
function pricesView(): string {
  const boss = GATE.role() !== "cashier", d = decimals(), planned = P.prices.filter((x) => x.state === "planned");
  return `${backLink()}<h2>${esc(t("fu_prices"))}</h2>${done()}<section class="card">${(["petrol", "diesel"] as const).map((g) => `<div class="row"><div><strong>${esc(t(FV_GRADE[g]!))}</strong><span class="sub"><bdi>${esc(fvPer(V, P.live[g]!, P.s.unit))}</bdi></span></div>${boss ? `<button class="secondary" data-act="grade:${g}" aria-pressed="${F.grade === g}">${esc(t("change"))}</button>` : ""}</div>`).join("")}${planned.map((x) => `<p>${icon("ui-clock")} ${esc(t("fu_price_planned", { fuel: t(FV_GRADE[x.grade]!), price: price(x.price), time: clock(x.at) }))}</p>`).join("")}</section>
    ${boss ? `<section class="card">${error("sPrice")}<label class="field" for="sPrice"><span>${esc(t("fu_new_price", { fuel: t(FV_GRADE[F.grade]!) }))}</span><input id="sPrice" data-field="price" value="${esc(F.price)}" placeholder="${esc(fuTyped(P.live[F.grade]!, d + 3, C.locale()).replace(/0{1,2}$/, ""))}" inputmode="decimal" autocomplete="off"></label><div class="acts"><button class="primary" data-act="set:now">${esc(t("fu_change_now"))}</button><button class="secondary" data-act="set:night">${esc(t("fu_at_midnight"))}</button></div></section>` : `<p>${esc(t("fd_ask_manager"))}</p>`}<p class="sub">${esc(t("fu_price_rule"))}</p>`;
}
function toYard(): void { clear(); S.view = "yard"; S.at = ""; }

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "station.till", "Station till", { short_side: 768, touch: true, speaker: true, camera: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** The station till is a tablet with a touch screen, or with keys and no touch (catalog/devices.v1.json: the tablet); the panel chooses. */
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the pumps, one pump or charger, the basket and the prices; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH, step: S.view === "yard" ? undefined : S.view } : null),
    state: S, keys: ["view", "at"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function back(): void { if (TRAIL?.canBack()) { clear(); TRAIL.back(); } else { toYard(); draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-pos")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${stopBar()}${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${body()}</div>${stopBar()}${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function body(): string {
  if (GATE.limited) { S.view = "yard"; S.at = ""; }
  return S.view === "pump" && PUMPS.includes(S.at) ? pumpView() : S.view === "charger" && POINTS.includes(S.at) ? chargerView() : S.view === "basket" ? basketView() : S.view === "prices" ? pricesView() : yardView();
}
const tell = (r: FuRes | TlRes, how = ""): boolean => { if (r.ok) return true; F.msg = t(FV_WHY[r.why ?? ""] ?? "fu_w_busy"); F.how = how || t("fd_ask_manager"); return false; };
const wrong = (word: string): void => { F.msg = t(word); F.how = t("fd_type_again"); };
function act(a: string): void {
  const [k = "", ...more] = a.split(":"), v = more.join(":");
  if (k === "stopall") { P.stop(null, GATE.open ? me() : ""); draw(); return; }      // never asks for a PIN, signed in or not
  if (GATE.act(a)) { if (!GATE.open) toYard(); return; }
  if (k === "back") { back(); return; }
  if (GATE.limited) { draw(); return; }
  if (k !== "view") F.done = ""; F.msg = ""; F.how = "";
  if (k === "view") { if (v === "yard") toYard(); else { clear(); S.view = v as View; S.at = ""; } }
  else if (k === "pump" || k === "charger") { clear(); S.view = k; S.at = v; }
  else if (k === "grade") { F.grade = v as FuGrade; F.price = ""; }
  else if (k === "goon") P.goOn(me()); else if (k === "goone") P.goOn(me(), S.at); else if (k === "stopone") P.stop(S.at, me());
  else if (k === "let") { if (tell(P.authorise(S.at, me()))) F.first = false; } else if (k === "ask") F.first = !F.first;
  else if (k === "much") F.money = gvTyped(Number(v), decimals());
  else if (k === "first") { const n = readUnits(F.money, decimals()); if (!n) wrong("ga_bad_amount"); else if (tell(P.prepay(S.at, F.grade, n, "cash", me()))) { F.first = false; F.money = ""; F.done = t("fu_prepay_ok", { amount: money(n) }); } }
  else if (k === "back_") { if (tell(P.giveBack(v, me()))) F.done = t("fu_gave_back"); }
  else if (k === "off") { if (tell(P.driveOff(v, me()))) F.done = t("fu_drive_off_done"); }
  else if (k === "endc") tell(EV.end(S.at, METER[S.at] ?? 0)); else if (k === "leftc") tell(EV.leave(S.at));
  else if (k === "add" || k === "addc") { if (tell(k === "add" ? B.add(basket(), v) : B.addCharge(basket(), v), " ")) { clear(); S.view = "basket"; S.at = ""; } }
  else if (k === "item") tell(TILL.add(basket(), v)); else if (k === "less") { const l = sale()?.lines.find((x) => x.id === v); if (l) TILL.less(SALE, v, l.qty > 1000 ? 1000 : l.qty, me()); }
  else if (k === "age") TILL.age(SALE, v === "refused" ? "refused" : "looked_older", me());
  else if (k === "given") F.given = gvTyped(Number(v), decimals()); else if (k === "cash") cash(); else if (k === "card") { const r = TILL.pay(SALE, "card", TILL.due(SALE)); if (r.ok) CARDS.push({ sale: SALE, pay: r.id!, at: Date.now() }); }
  else if (k === "set") setPrice(v === "night");
  draw();
}
function cash(): void {
  const due = TILL.due(SALE), g = readUnits(F.given || gvTyped(due, decimals()), decimals()); if (g === null) { wrong("ga_bad_amount"); return; } if (g < due) { wrong("ga_short"); return; }
  if (tell(TILL.pay(SALE, "cash", due, { given: g }))) paid(due, g - due);
}
function paid(amount: number, back: number): void { B.settle(SALE); clear(); F.done = [t("fu_paid", { amount: money(amount) }), back ? t("ga_give_back", { amount: money(back) }) : ""].filter(Boolean).join(" "); S.view = "yard"; S.at = ""; }
function setPrice(night: boolean): void {
  const n = fuReadPrice(F.price, decimals() + 3, C.locale(), P.live[F.grade]!); if (!n) { wrong("ga_bad_amount"); return; } if (fuFarPrice(n, P.live[F.grade]!) && F.sure !== n) { F.sure = n; F.msg = t("fu_far_price", { price: fvPer(V, P.live[F.grade]!, P.s.unit) }); F.how = t("fu_far_how"); return; } const at = night ? (Math.floor(now() / 86_400) + 1) * 86_400 : now();
  if (tell(P.plan(F.grade, n, at, me()))) { F.done = night ? t("fu_price_planned", { fuel: t(FV_GRADE[F.grade]!), price: price(n), time: clock(at) }) : `${t(FV_GRADE[F.grade]!)}: ${fvPer(V, n, P.s.unit)}`; F.price = ""; }
}
/** The card partner answers a moment later (a sample answer here); only that answer pays. */
function cards(): boolean {
  const due = CARDS.filter((c) => S.online && Date.now() - c.at > 1500); if (!due.length) return false; CARDS = CARDS.filter((c) => !due.includes(c));
  for (const c of due) { const n = TILL.sale(c.sale)!.pays.find((p) => p.id === c.pay)!.amount; TILL.answer(c.sale, c.pay, S.fail ? "failed" : "confirmed"); if (S.fail) { F.msg = t("fu_card_failed"); F.how = t("fd_try_again"); } else if (c.sale === SALE) paid(n, 0); else B.settle(c.sale); } return true;
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "yard", "pump_free", "pump_filling", "pump_to_pay", "pay_first", "money_back", "charger", "charge_ended", "basket_empty", "basket_full", "age_check", "too_little", "card_waiting", "paid", "prices", "far_price", "price_planned", "all_stopped", "locked_stopped"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); toYard(); draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    if (k === "locked_stopped") { GATE.lockNow(); toYard(); act("stopall"); return; }
    GATE.goAfterPin(() => { seed(); toYard(); const full = ["basket_full", "too_little", "card_waiting", "paid"].includes(k);
      if (k === "pump_free") act("pump:P1"); if (k === "pump_filling") { act("pump:P1"); act("let"); drivers(); drivers(); drivers(); } if (k === "pump_to_pay") act("pump:P2"); if (k === "pay_first") { act("pump:P1"); act("ask"); }
      if (k === "money_back") { P.prepay("P1", "petrol", 100 * unitMinor(), "cash", me()); for (let i = 0; i < 14; i++) drivers(); act("pump:P1"); }
      if (k === "charger" || k === "charge_ended") act("charger:E1"); if (k === "charge_ended") { act("endc"); act("leftc"); }
      if (k === "basket_empty") act("view:basket"); if (full || k === "age_check") { act(`add:${P.unpaid()[0]!.id}`); act("item:coffee"); if (k === "age_check") act("item:beer"); }
      if (k === "too_little") { F.given = gvTyped(100, decimals()); act("cash"); } if (k === "card_waiting") act("card"); if (k === "paid") act("cash");
      if (k === "prices" || k === "price_planned" || k === "far_price") act("view:prices"); if (k === "far_price") { F.price = fuTyped(18_490 * unitMinor(), decimals() + 3, C.locale()); act("set:now"); } if (k === "price_planned") { P.plan("petrol", 1899 * unitMinor(), (Math.floor(now() / 86_400) + 1) * 86_400, "m1"); draw(); }
      if (k === "all_stopped") act("stopall");
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const f = el.dataset["field"] ?? "", v = plain(el.value).slice(0, 120);
    if (f === "money" || f === "price" || f === "given") F[f] = v;
    if (f === "given" && SALE) { const g = readUnits(v, decimals()), due = TILL.due(SALE), b = document.getElementById("sBack"); if (b) b.textContent = g !== null && g > due ? t("ga_give_back", { amount: money(g - due) }) : ""; } });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    const was = S.country; if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (S.country !== was) { seed(); toYard(); } if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); P.tick(); const moved = drivers(), typing = document.activeElement instanceof HTMLInputElement && !!document.activeElement.closest("#screen"); if (cards() || GATE.tick() || (moved && !typing && GATE.open && S.view !== "basket" && S.view !== "prices")) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
