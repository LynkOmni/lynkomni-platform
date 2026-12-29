/** LynkStation on a driver's own phone (build section 9; STATION UPDATE, master blueprint 88.4, 88.5 and 88.17, emulator station.driver;
 *  the station's public page): stations nearby on the map with what is open and the cheapest first, the prices and what is free, paying at the pump, a charge, and fuel or gas brought to the door. A pump
 *  starts only when the payment's provider confirms, and only what was filled is paid. An order is handed over only on the customer's own
 *  code, which is made on this phone. The buttons beside it play the station. The real rules are ts/src/stationlive.ts, stationcharge.ts
 *  and stationorders.ts. Sample data only. */
import { hardwareNoneHtml } from "../../../ts/src/devicenote.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, plain, randomBelow, panelChange, panelHtml, stateButtons, pageWaiting } from "../../../ts/src/emulator.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import type { UserState } from "../../../ts/src/pos.js";
import { DeviceMode, wireDevice, deviceChoiceHtml } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { LiveStation } from "../../../ts/src/stationlive.js";
import type { FuFill, FuRes, FuSetup, FuWay } from "../../../ts/src/stationlive.js";
import { fuRead } from "../../../ts/src/station.js";
import type { FuGrade } from "../../../ts/src/station.js";
import { FuChargers } from "../../../ts/src/stationcharge.js";
import type { FuCharge } from "../../../ts/src/stationcharge.js";
import { FuOrders } from "../../../ts/src/stationorders.js";
import type { FuOrder, FuWant } from "../../../ts/src/stationorders.js";
import { FuFood } from "../../../ts/src/stationfood.js";
import type { FuMeal } from "../../../ts/src/stationfood.js";
import { fuPlace } from "../../../ts/src/stationplace.js";
import { FleetMap } from "../../../ts/src/fleetmap.js";
import { mrSays, mrWay } from "../../../ts/src/maproad.js";
import { mwLand } from "../../../ts/src/mapworld.js";
import { fsFind, fsOld, fsShow } from "../../../ts/src/stationfind.js";
import type { FsNow, FsStation, FsWant } from "../../../ts/src/stationfind.js";
import { FV_GRADE, FV_ORDER, FV_WHY, fvPer, fvPumpLook, fvQty, fvState } from "../../../ts/src/stationview.js";
import type { FvCtx } from "../../../ts/src/stationview.js";

declare const DATA: Build;
const S: PanelState & { ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <E extends HTMLElement>(sel: string): E => document.querySelector(sel) as E;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });

// ---- the real engines, with a sample station
const now = (): number => Math.floor(Date.now() / 1000), DAY_S = 86_400, PUMPS = ["P1", "P2", "P3"], POINTS = ["E1", "E2"], FUELS = ["petrol", "diesel"] as const;
const decimals = (): number => { try { return new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
const num = (n: number, places: number): string => new Intl.NumberFormat(C.locale(), { minimumFractionDigits: places === 3 ? 2 : 0, maximumFractionDigits: places }).format(n / 10 ** places);
/** A price may have more decimals than money: 1.849. */
const price = (n: number): string => { const d = decimals(); try { return new Intl.NumberFormat(C.locale(), { style: "currency", currency: C.pack().currency, minimumFractionDigits: d, maximumFractionDigits: d + 3 }).format(n / 1000 / 10 ** d); } catch { return String(n / 1000 / 10 ** d); } };
const money = (n: number): string => C.money(n);
const V: FvCtx = { t, icon: (id) => icon(id), money, price, num };
/** Sample prices in the money of the country chosen, not a real station's. */
const unitMinor = (): number => (decimals() === 0 ? 1000 : 100 * 10 ** (decimals() - 2));
let P = null as unknown as LiveStation, EV = null as unknown as FuChargers, ORD = null as unknown as FuOrders, EAT = null as unknown as FuFood, PAID: { at: number; what: string; amount: number }[] = [], CODES: Record<string, string> = {}, WAITS: { kind: "pump" | "charge" | "order" | "food" | "back"; id: string; pay: string; at: number }[] = [], NO = 0, WH = 0;
/** What the driver chose and typed. */
const F = { tab: "here" as "near" | "here" | "food" | "order" | "mine", find: "petrol" as FsWant, shut: false, at: "", want: {} as Record<string, number>, to: "", pump: "", grade: "petrol" as FuGrade, money: 0, fill: "", point: "", charge: "", kind: "fuel" as "fuel" | "gas", qty: "", gas: "12", count: 1, empties: 1, day: 1, msg: "", how: "", good: "" };
function seed(): void {
  const u = unitMinor(), setup: FuSetup = { id: "S1", unit: "litre", currency: C.pack().currency, cash_step: 1, digits: 9, offset: 0, regulated: false, no_discount: false, pumps: PUMPS.map((id) => ({ id, mode: "card", nozzles: FUELS.map((grade, i) => ({ id: `${id}-${i + 1}`, grade, tank: `T${i + 1}`, meter: 0 })) })), prices: { petrol: 1849 * u, diesel: 1729 * u }, people: [{ id: "m1", role: "manager" }, { id: "d1", role: "driver" }] };
  P = new LiveStation(setup, "phone", now); EV = new FuChargers(P, POINTS.map((id) => ({ id, most: 50_000 })), 100_000, { bands: [{ from_min: 0, to_min: 0, kwh: 420 * u }], minute: 0, start: 0, idle_minute: 0, idle_free_s: 900 });
  ORD = new FuOrders(P, { fuel: { diesel: { least: 100_000, most: 2_000_000 }, petrol: { least: 50_000, most: 200_000 } }, gas: [{ id: "6", price: 9 * u, deposit: 25 * u }, { id: "12", price: 17 * u, deposit: 40 * u }], fee: 15 * u, free_from: 1000 * u });
  EAT = new FuFood(P, [{ id: "coffee", name: "fu_i_coffee", price: 3 * u }, { id: "sandwich", name: "fu_i_sandwich", price: 6 * u }, { id: "water", name: "fu_i_water", price: 2 * u }]);
  CODES = {}; WAITS = []; NO = 0; WH = 0; PAID = []; Object.assign(F, { tab: "here", find: "petrol", shut: false, at: "", want: {}, to: "", pump: "", grade: "petrol", money: 0, fill: "", point: "", charge: "", kind: "fuel", qty: "", gas: "12", count: 1, empties: 1, day: 1, msg: "", how: "", good: "" });
  P.authorise("P3", "m1"); P.up("P3", "P3-1", 0, ++NO); ORD.load("V1", "P1-2", 3_000_000, "d1");
}
const today = (): number => Math.floor(now() / DAY_S), dayName = (d: number): string => new Intl.DateTimeFormat(C.locale(), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(d * DAY_S * 1000));
const WAYS = (): [FuWay, string][] => ([["card", "method_card"], ["mobile_money", "method_mobile_money"]] as [FuWay, string][]).filter(([m]) => C.methodOk(m, S.realUser));
const picks = (label: string, list: readonly { act: string; name: string; on?: boolean; off?: boolean }[]): string => `<div class="fy-picks" role="group" aria-label="${esc(label)}">${list.map((x) => `<button type="button" data-act="${esc(x.act)}"${x.on === undefined ? "" : ` aria-pressed="${x.on}"`}${x.off ? " disabled" : ""}>${esc(x.name)}</button>`).join("")}</div>`;
const says = (): string => `${F.good ? noticeHtml(t, { level: "success", text: F.good }) : ""}${F.msg ? noticeHtml(t, { level: "error", text: F.msg, how: F.how || t("fd_try_again") }) : ""}`;
const payWays = (kind: string): string => (S.online ? `<p>${esc(t("fu_y_pay_way"))}</p>${picks(t("fu_y_pay_way"), WAYS().map(([m, w]) => ({ act: `pay:${kind}:${m}`, name: t(w) })))}` : noticeHtml(t, { level: "info", text: t("fu_y_offline") }));
const waiting = (kind: string): boolean => WAITS.some((w) => w.kind === kind);
/** Stations nearby: sample ones around Horizon, in the time of the country chosen. Where the driver is, only the map part knows, after they asked. */
const near = (): FsStation[] => { const u = unitMinor(), cur = C.pack().currency, t0 = now(), off = zoneOff(), m = Math.floor((t0 + off) / 60) % 1440, week = (a: number, b: number): [number, number, number][] => [0, 1, 2, 3, 4, 5, 6].map((d) => [d, (a + 1440) % 1440, (b + 1440) % 1440]); return [
  { id: "S1", name: "Horizon", at: [-1_285_500, 36_821_500], offset: off, currency: cur, hours: [], price: { petrol: P.live["petrol"]!, diesel: P.live["diesel"]!, charge: EV.plan.bands[0]!.kwh }, told: t0 },
  { id: "S2", name: "Palm Street", at: [-1_262_000, 36_803_000], offset: off, currency: cur, hours: week(m - 300, m + 240), price: { petrol: 1829 * u, diesel: 1749 * u }, told: t0 - 900 },
  { id: "S3", name: "River Road", at: [-1_309_000, 36_846_000], offset: off, currency: cur, hours: week(m + 420, m - 60), price: { petrol: 1799 * u, diesel: 1699 * u, charge: 390 * u }, told: t0 - 7200 },
  { id: "S4", name: "Hill Top", at: [-1_300_500, 36_786_000], offset: off, currency: cur, hours: [], price: { petrol: 1789 * u }, told: t0 - 2 * DAY_S }]; };
const zoneOff = (): number => { try { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: C.pack().tz, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, Number(x.value)])); return Date.UTC(p["year"]!, p["month"]! - 1, p["day"]!, p["hour"]!, p["minute"]!) / 1000 - Math.floor(now() / 60) * 60; } catch { return 0; } };
const FIND: readonly FsWant[] = [...FUELS, "charge"], per = (w: FsWant, n: number): string => fvPer(V, n, w === "charge" ? "kwh" : "litre"), when = (s: number): string => (now() - s < DAY_S / 2 && s - now() < DAY_S / 2 ? C.clock(s * 1000) : `${C.date(s * 1000)}, ${C.clock(s * 1000)}`);
let ME = "";
const MAP: FleetMap = new FleetMap({ t: (k, v) => t(k, v), all: () => t("fu_y_see_all"), dark: () => S.dark, locale: () => C.locale(), home: () => ({ country: C.pack().sample ? "" : C.pack().code, zone: C.pack().tz }), moved: () => { const me = MAP.me()?.join() ?? ""; if (me !== ME) { ME = me; queueMicrotask(draw); } else { const el = document.getElementById("screen"); if (el) onMap(el); } } });
const nearList = (): { s: FsStation; now: FsNow }[] => fsFind(near(), F.find, now(), C.pack().currency, F.shut);
const wayTo = (s: FsStation) => { const me = MAP.me(); return me && mrWay(mwLand(), me, s.at, now()); };
const short = (n: number): string => { const d = decimals(); return new Intl.NumberFormat(C.locale(), { minimumFractionDigits: d, maximumFractionDigits: d + 3 }).format(n / 1000 / 10 ** d); };
function onMap(el: HTMLElement): void {
  const slot = el.querySelector<HTMLElement>("[data-nearmap]"); if (!slot) return; const list = nearList(), way = list.filter((x) => x.s.id === F.at).map((x) => wayTo(x.s))[0];
  const show = (spots: Parameters<typeof fsShow>[8]): ReturnType<typeof fsShow> => fsShow(list, F.find, F.at, "at", t("fu_y_tab_near"), price, way?.line, !way?.road, spots, short), first = show([]);
  if (first && MAP.ready(slot, first.key, first.fit ?? [])) MAP.show(slot, show(MAP.spots(list.map((x) => x.s.at)))!);
}
function nearView(): string {
  const list = nearList(), L = mrSays(C.locale());
  const card = ({ s, now: o }: { s: FsStation; now: FsNow }): string => { const on = F.at === s.id, w = on && wayTo(s); return `<section class="fy-card"><h3>${esc(s.name)}</h3><p class="due"><bdi>${esc(per(F.find, s.price[F.find]!))}</bdi></p><p>${icon(o.open ? "ui-check" : "ui-close")} ${esc(o.always ? t("fu_y_day_night") : t(o.open ? "mp_bz_until" : "mp_bz_opens", { time: when(o.next!) }))}</p>${fsOld(s, now()) ? noticeHtml(t, { level: "info", text: t("fu_y_old_price", { time: when(s.told) }) }) : `<p class="sub">${esc(t("fu_y_price_told", { time: when(s.told) }))}</p>`}${on ? `<p aria-live="polite">${esc(w ? (w.road ? t("fu_y_way_is", { km: L.km(w.m), time: L.time(w.s!) }) : t("mp_ans_none", { km: L.km(w.m) })) : t("fu_y_way_ask", { button: t("mp_near_me") }))}</p>` : ""}<div class="fy-picks"><button type="button" data-act="at:${s.id}" aria-pressed="${on}">${esc(t("fu_y_way"))}</button>${s.id === "S1" ? `<button type="button" data-act="tab:here">${esc(t("fu_y_open_station"))}</button>` : ""}</div></section>`; };
  return `<section class="fy-card"><h2>${esc(t("fu_y_tab_near"))}</h2>${picks(t("fu_y_what"), FIND.map((w) => ({ act: `find:${w}`, name: t(w === "charge" ? "fu_charge" : FV_GRADE[w]!), on: F.find === w })))}${picks(t("fu_y_closed_too"), [{ act: "shut", name: t("fu_y_closed_too"), on: F.shut }])}${list.length ? "<div data-nearmap></div>" : `<p>${esc(t("mp_bz_none"))}</p>`}</section>${list.map(card).join("")}`;
}
function pumpCard(): string {
  const p = F.pump ? P.now_[F.pump]! : null, u = unitMinor(), n = PUMPS.indexOf(F.pump) + 1, mine = P.fills.find((f) => f.id === F.fill);
  const head = `<h3>${esc(t("fu_y_pay_here"))}</h3>`;
  if (mine) return `<section class="fy-card" aria-live="polite">${head}<p>${icon("ui-check")} ${esc(t("fu_y_done", { qty: fvQty(V, mine.qty, "litre"), amount: money(mine.amount) }))}</p>${mine.back ? `<p>${esc(t("fu_y_back", { amount: money(mine.back.amount) }))}</p>` : ""}<div class="fy-picks"><button type="button" data-act="again">${esc(t("done"))}</button></div></section>`;
  if (p?.need) return `<section class="fy-card" aria-live="polite">${head}<p><strong>${esc(t("fu_pump", { n }))}</strong></p>${p.state === "filling" ? `${fvState(V, fvPumpLook(P, F.pump))}<p class="due"><bdi>${esc(money(P.running(F.pump)))}</bdi></p><p>${esc(fvQty(V, p.qty, "litre"))}</p>` : waiting("pump") ? `<p>${chip("sent")} ${esc(t("fu_y_wait"))}</p>` : `<p>${icon("ui-check")} ${esc(t("fu_y_go"))}</p>`}</section>`;
  return `<section class="fy-card">${head}<p>${esc(t("fu_y_which_pump"))}</p>${picks(t("fu_y_which_pump"), PUMPS.map((id, i) => ({ act: `pump:${id}`, name: t("fu_pump", { n: i + 1 }), on: F.pump === id, off: P.now_[id]!.state !== "free" })))}${F.pump ? `${picks(t("fu_which_fuel"), FUELS.map((g) => ({ act: `grade:${g}`, name: t(FV_GRADE[g]!), on: F.grade === g })))}<p>${esc(t("fu_y_up_to"))}</p>${picks(t("fu_y_up_to"), [20, 50, 100].map((x) => ({ act: `money:${x * u}`, name: money(x * u), on: F.money === x * u })))}<p class="sub">${esc(t("fu_y_only"))}</p>${F.money ? payWays("pump") : ""}` : ""}</section>`;
}
const HOLD_MIN = 30, held = () => EV.holds.find((h) => h.who === "me" && h.point === F.point && h.until > now());
function chargeCard(): string {
  const c = EV.list.find((x) => x.id === F.charge), head = `<h3>${esc(t("fu_y_charge_here"))}</h3>`, per = fvPer(V, EV.plan.bands[0]!.kwh, "kwh");
  if (c && c.state !== "done") return `<section class="fy-card" aria-live="polite">${head}<p><strong>${esc(t("fu_charger", { n: POINTS.indexOf(c.point) + 1 }))}</strong> · ${esc(per)}</p><p class="due"><bdi>${esc(fvQty(V, EV.given(c), "kwh"))}</bdi></p><div class="fy-picks"><button type="button" data-act="endcharge">${esc(t("fu_y_stop"))}</button></div></section>`;
  if (c) return `<section class="fy-card" aria-live="polite">${head}<p>${esc(fvQty(V, EV.given(c), "kwh"))} · ${esc(per)}</p>${EV.due(c) > 0 ? `<p class="due"><bdi>${esc(t("fu_y_to_pay", { amount: money(EV.due(c)) }))}</bdi></p>${payWays("charge")}` : waiting("charge") ? `<p>${chip("sent")} ${esc(t("waiting_partner"))}</p>` : `<p>${icon("ui-check")} ${esc(t("fu_paid", { amount: money(c.bill?.total ?? 0) }))}</p><div class="fy-picks"><button type="button" data-act="again">${esc(t("done"))}</button></div>`}</section>`;
  return `<section class="fy-card">${head}<p>${esc(t("fu_y_which_point"))}</p>${picks(t("fu_y_which_point"), POINTS.map((id, i) => ({ act: `point:${id}`, name: t("fu_charger", { n: i + 1 }), on: F.point === id, off: !!EV.at(id) })))}${F.point ? `<p>${esc(per)}</p>${S.online ? `<button type="button" class="primary" data-act="startcharge">${esc(t("fu_y_start"))}</button>${held() ? `<p>${icon("ui-check")} ${esc(t("fu_y_held", { time: C.clock(held()!.until * 1000) }))}</p><div class="fy-picks"><button type="button" data-act="letgo">${esc(t("fu_y_let_go"))}</button></div>` : `<div class="fy-picks"><button type="button" data-act="hold">${esc(t("fu_y_hold", { n: num(HOLD_MIN, 0) }))}</button></div>`}` : noticeHtml(t, { level: "info", text: t("fu_y_offline") })}` : ""}</section>`;
}
const hereView = (): string => `<section class="fy-card"><h2>Horizon</h2><dl class="fy-prices">${FUELS.map((g) => `<div><dt>${esc(t(FV_GRADE[g]!))}</dt><dd><bdi>${esc(fvPer(V, P.live[g]!, "litre"))}</bdi></dd></div>`).join("")}<div><dt>${esc(t("fu_charge"))}</dt><dd><bdi>${esc(fvPer(V, EV.plan.bands[0]!.kwh, "kwh"))}</bdi></dd></div></dl><p>${esc(t("fu_board_pumps", { n: PUMPS.filter((id) => P.now_[id]!.state === "free").length }))} · ${esc(t("fu_board_points", { n: POINTS.filter((id) => !EV.at(id)).length }))}</p></section>${pumpCard()}${chargeCard()}`;
/** What is asked for, read from the choices and the box; a quantity that cannot be read is never guessed. */
const want = (): FuWant | null => { const day = today() + F.day; if (F.kind === "gas") return { kind: "gas", gas: F.gas, count: F.count, empties: Math.min(F.empties, F.count), day }; const q = fuRead(F.qty, 3, C.locale()); return q === null ? null : { kind: "fuel", grade: F.grade, qty: q, day }; };
function quoteHtml(): string {
  const w = want(), q = w && ORD.quote(w); if (!q) return ""; const rows: [string, string][] = [[F.kind === "gas" ? t("fu_gas") : t(FV_GRADE[F.grade]!), money(q.goods)], ...(q.deposit ? [[t("fu_y_deposit"), money(q.deposit)] as [string, string]] : []), [t("fu_y_tab_order"), q.fee ? money(q.fee) : t("fu_y_free")], [t("fu_y_total"), money(q.total)]];
  return `<dl class="fy-prices">${rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd><bdi>${esc(b)}</bdi></dd></div>`).join("")}</dl><p class="sub">${esc(t("fu_y_most"))}</p>`;
}
function orderView(): string {
  const o = ORD.offer.fuel[F.grade]!, fuel = `${picks(t("fu_which_fuel"), FUELS.map((g) => ({ act: `grade:${g}`, name: `${t(FV_GRADE[g]!)} · ${fvPer(V, P.live[g]!, "litre")}`, on: F.grade === g })))}<label class="field" for="fyQty"><span>${esc(t("fu_y_how_much"))} (${esc(fvQty(V, 0, "litre").replace(/[\p{Nd}.,٫٬\s]/gu, ""))})</span><input id="fyQty" data-field="qty" value="${esc(F.qty)}" placeholder="${esc(num(500_000, 3).replace(/[.,٫]\p{Nd}+$/u, ""))}" inputmode="decimal" autocomplete="off"></label><p class="sub">${esc(t("fu_y_between", { a: fvQty(V, o.least, "litre"), b: fvQty(V, o.most, "litre") }))}</p>`;
  const some = [1, 2, 3, 4], gas = `${picks(t("fu_gas"), ORD.offer.gas.map((k) => ({ act: `gas:${k.id}`, name: `${t("fu_cyl", { kg: k.id })} · ${money(k.price)}`, on: F.gas === k.id })))}<p>${esc(t("fu_y_count"))}</p>${picks(t("fu_y_count"), some.map((n) => ({ act: `count:${n}`, name: num(n, 0), on: F.count === n })))}<p>${esc(t("fu_y_empties"))}</p>${picks(t("fu_y_empties"), [0, ...some].filter((n) => n <= F.count).map((n) => ({ act: `empties:${n}`, name: num(n, 0), on: Math.min(F.empties, F.count) === n })))}`;
  return `<section class="fy-card"><h2>${esc(t("fu_y_what"))}</h2>${says()}${picks(t("fu_y_what"), [{ act: "kind:fuel", name: `${t("fu_g_petrol")}, ${t("fu_g_diesel")}`, on: F.kind === "fuel" }, { act: "kind:gas", name: t("fu_gas"), on: F.kind === "gas" }])}${F.kind === "fuel" ? fuel : gas}<p>${esc(t("fu_y_day"))}</p>${picks(t("fu_y_day"), [1, 2, 3].map((n) => ({ act: `day:${n}`, name: dayName(today() + n), on: F.day === n })))}<div id="fyQuote" aria-live="polite">${quoteHtml()}</div>${S.online ? `<button type="button" class="primary" data-act="place">${esc(t("fu_y_place"))}</button>` : noticeHtml(t, { level: "info", text: t("fu_y_offline") })}</section>`;
}
/** Food and drinks ahead: what, how many, where it goes, the price, then the payment; the kitchen sees it only once it is paid. */
const MEAL: Record<FuMeal["state"], { word: string; icon: string; tone: "ask" | "calm" | "busy" | "stop" }> = { waiting: { word: "waiting_partner", icon: "ui-clock", tone: "ask" }, paid: { word: "fu_f_paid", icon: "ui-clock", tone: "busy" }, ready: { word: "fu_f_ready", icon: "ui-check", tone: "ask" }, handed: { word: "fu_f_handed", icon: "ui-check", tone: "calm" }, failed: { word: "fu_y_failed", icon: "ui-close", tone: "stop" }, cancelled: { word: "fu_o_cancelled", icon: "ui-close", tone: "stop" }, refund_due: { word: "fu_f_refund", icon: "ui-clock", tone: "ask" }, refunded: { word: "fu_gave_back", icon: "ui-check", tone: "calm" } };
const where = (act_: string, on: string): string => `<p>${esc(t("fu_y_where"))}</p>${picks(t("fu_y_where"), ["", ...PUMPS].map((id) => ({ act: `${act_}:${id}`, name: fuPlace(t, id), on: on === id })))}`;
const mealName = (m: FuMeal): string => m.lines.map((l) => `${num(l.qty, 0)} × ${t(l.name)}`).join(", ");
function foodView(): string {
  const total = EAT.total(F.want), now_ = EAT.list.filter((m) => m.who === "me").slice().reverse();
  const card = (m: FuMeal): string => `<section class="fy-card" aria-live="polite"><h3>${esc(mealName(m))}</h3>${fvState(V, MEAL[m.state])}<p class="sub">${esc(fuPlace(t, m.to))} · <bdi>${esc(money(m.total))}</bdi></p>${m.state === "paid" ? where(`move:${m.id}`, m.to) : ""}</section>`;
  return `${says()}${now_.map(card).join("")}<section class="fy-card"><h2>${esc(t("fu_y_tab_food"))}</h2>${EAT.menu.map((d) => `<p>${esc(t(d.name))} · <bdi>${esc(money(d.price))}</bdi></p>${picks(t(d.name), [0, 1, 2, 3].map((n) => ({ act: `want:${d.id}:${n}`, name: num(n, 0), on: (F.want[d.id] ?? 0) === n })))}`).join("")}${where("to", F.to)}${total ? `<p class="due"><bdi>${esc(t("fu_y_to_pay", { amount: money(total) }))}</bdi></p>${payWays("food")}` : ""}</section>`;
}
const orderName = (o: FuOrder): string => (o.kind === "fuel" ? `${t(FV_GRADE[o.grade!]!)} · ${fvQty(V, o.given || o.qty, "litre")}` : `${t("fu_cyl", { kg: o.gas ?? "" })} · ${t("fu_v_cylinders", { n: o.given || o.count })}`);
function mineView(): string {
  const mine = ORD.list.filter((o) => o.who === "me").slice().reverse(); const slips = PAID.length ? `<section class="fy-card"><h3>${esc(t("fu_y_receipts"))}</h3><dl class="fy-prices">${PAID.slice().reverse().map((x) => `<div><dt>${esc(x.what)}<br><span class="sub">${esc(`${C.date(x.at)}, ${C.clock(x.at)}`)}</span></dt><dd><bdi>${esc(money(x.amount))}</bdi></dd></div>`).join("")}</dl></section>` : ""; if (!mine.length) return `<section class="fy-card"><h2>${esc(t("fu_y_tab_mine"))}</h2><p>${esc(t("fu_y_none"))}</p><button type="button" class="primary" data-act="tab:order">${esc(t("fu_y_place"))}</button></section>${slips}`;
  return `${says()}${mine.map((o) => { const q = o.amount || ORD.quote({ kind: o.kind, day: o.day, ...(o.kind === "fuel" ? { grade: o.grade!, qty: o.qty } : { gas: o.gas!, count: o.count, empties: o.empties }) })?.total || 0; return `<section class="fy-card" aria-live="polite"><h3>${esc(orderName(o))}</h3>${fvState(V, FV_ORDER[o.state]!)}<p class="sub">${esc(dayName(o.day))} · <bdi>${esc(money(q))}</bdi></p>${o.why ? `<p>${esc(o.why.startsWith("fu_") ? t(o.why) : o.why)}</p>` : ""}${o.state === "accepted" || o.state === "on_the_way" ? `<p>${esc(t("fu_y_code"))}</p><p class="fy-code" dir="ltr">${esc(CODES[o.id] ?? "")}</p><p class="sub">${esc(t("fu_y_code_how"))}</p>` : ""}${o.state === "placed" || o.state === "accepted" ? `<div class="fy-picks"><button type="button" data-act="cancel:${esc(o.id)}">${esc(t("fu_y_cancel"))}</button></div>` : ""}${o.state === "delivered" ? (WAITS.some((w) => w.id === o.id) ? `<p>${chip("sent")} ${esc(t("waiting_partner"))}</p>` : payWays(`order:${o.id}`)) : ""}</section>`; }).join("")}${slips}`;
}
const DM = new DeviceMode(DEVICES, "smartphone");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => null, back: () => undefined, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
const WAIT = new PageWait();
function draw(): void {
  const el = $("#screen"), top = el.scrollTop; DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned);
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  el.innerHTML = `<p class="qp-addr" dir="ltr">shop.lynkomni.com/horizon</p><nav class="fy-tabs" aria-label="${esc(t("title"))}">${(["near", "here", "food", "order", "mine"] as const).map((k) => `<button type="button" data-act="tab:${k}" aria-pressed="${F.tab === k}">${esc(t(k === "near" ? "fu_y_tab_near" : k === "here" ? "fu_y_tab_here" : k === "food" ? "fu_y_tab_food" : k === "order" ? "fu_y_tab_order" : "fu_y_tab_mine"))}</button>`).join("")}</nav><div class="fy-body" data-wait-area data-wrap data-shape="record">${F.tab === "near" ? nearView() : F.tab === "food" ? foodView() : F.tab === "order" ? orderView() : F.tab === "mine" ? mineView() : `${says()}${hereView()}`}</div>`;
  onMap(el); el.scrollTop = top; wireNotices(el);
  const tl = $("#till"), o = ORD.list.filter((x) => x.who === "me").at(-1), p = F.pump ? P.now_[F.pump]! : null, b = (a: string, k: string, off: boolean): string => `<button type="button" data-act="site:${a}"${off ? " disabled" : ""}>${esc(t(k))}</button>`; applyRoot(tl, W);
  tl.innerHTML = `<h3>${esc(t("fu_play"))}</h3><div class="tbtns">${b("fill", "fu_play_fill", !(p?.held && p.state === "free"))}${b("yes", "fu_y_say_yes", o?.state !== "placed")}${b("no", "fu_y_say_no", o?.state !== "placed")}${b("leave", "fu_y_leaves", o?.state !== "accepted")}${b("bring", "fu_y_brings", o?.state !== "on_the_way")}${b("food_make", "fu_f_play_make", meal()?.state !== "paid")}${b("food_no", "fu_f_play_no", meal()?.state !== "paid")}${b("food_hand", "fu_f_play_hand", meal()?.state !== "ready")}</div>`;
  pageWaiting(WAIT, S, el, t, draw);
}
const meal = (): FuMeal | undefined => EAT.list.filter((m) => m.who === "me").at(-1);
const tell = (r: FuRes): boolean => { if (r.ok) return true; F.msg = t(r.why === "fu_why_amount" ? "fu_w_amount" : FV_WHY[r.why ?? ""] ?? "fu_w_busy"); F.how = t("fd_type_again"); return false; };
function act(a: string): void {
  const [k = "", v = "", w = "", x = ""] = a.split(":"); F.msg = ""; F.how = ""; F.good = ""; const o = ORD.list.filter((y) => y.who === "me").at(-1);
  if (k === "tab") F.tab = v as typeof F.tab; else if (k === "find") F.find = v as FsWant; else if (k === "shut") F.shut = !F.shut; else if (k === "at") F.at = F.at === v ? "" : v; else if (k === "pump") F.pump = v; else if (k === "grade") F.grade = v as FuGrade; else if (k === "money") F.money = Number(v); else if (k === "point") F.point = v; else if (k === "kind") F.kind = v as typeof F.kind; else if (k === "gas") F.gas = v; else if (k === "count") F.count = Number(v); else if (k === "empties") F.empties = Number(v); else if (k === "day") F.day = Number(v);
  else if (k === "want") F.want = { ...F.want, [v]: Number(w) }; else if (k === "to") F.to = v; else if (k === "move") tell(EAT.move(v, "me", w));
  else if (k === "hold") tell(EV.hold(F.point, "me", now(), now() + HOLD_MIN * 60, "")); else if (k === "letgo") { const h = held(); if (h) EV.letGo(h.id, "me"); }
  else if (k === "site" && v.startsWith("food_")) { const m = meal(); if (m) { if (v === "food_make") EAT.ready(m.id, "m1"); if (v === "food_no" && EAT.cannot(m.id, "m1").ok) WAITS.push({ kind: "back", id: m.id, pay: "", at: Date.now() }); if (v === "food_hand") EAT.hand(m.id, "m1"); } F.tab = "food"; }
  else if (k === "again") Object.assign(F, { pump: "", money: 0, fill: "", point: "", charge: "" });
  else if (k === "pay") pay(v, w, x);
  else if (k === "startcharge") { const r = EV.start(F.point, { meter: 0, most: 50_000, seen: true, who: "me" }); if (tell(r)) { F.charge = r.id ?? EV.at(F.point)!.id; WH = 0; } }
  else if (k === "endcharge") { const c = EV.list.find((y) => y.id === F.charge); if (c) { EV.end(c.point, Math.max(WH, EV.given(c))); EV.leave(c.point); } }
  else if (k === "place") { const q = want(), id = `O${ORD.list.length + 1}`, code = Array.from({ length: 6 }, () => randomBelow(10)).join(""); if (!q) { F.msg = t("fu_w_amount"); F.how = t("fd_type_again"); } else if (tell(ORD.place(id, "me", "home", q, code))) { CODES[id] = code; F.tab = "mine"; F.qty = ""; } }
  else if (k === "cancel") tell(ORD.cancel(v, "me"));
  else if (k === "site" && v === "fill" && P.now_[F.pump]?.held) { NO += 1; const nz = `${F.pump}-${P.now_[F.pump]!.need!.grade === "petrol" ? 1 : 2}`; P.up(F.pump, nz, P.meters[nz]!, NO); }
  else if (k === "site" && o) { if (v === "yes" || v === "no") ORD.answer(o.id, v === "yes", "m1", v === "no" ? "fu_y_why_no" : ""); if (v === "leave") tell(ORD.leave(o.id, "V1", "d1")); if (v === "bring") ORD.deliver(o.id, CODES[o.id]!, "d1", o.kind === "fuel" ? { from: 0, to: o.qty - Math.floor(o.qty / 100) } : { count: o.count, empties: o.empties }); F.tab = "mine"; }
  draw();
}
function pay(kind: string, a: string, b: string): void {
  if (kind === "pump") { const r = P.prepay(F.pump, F.grade, F.money, a as FuWay, ""); if (tell(r)) WAITS.push({ kind, id: F.pump, pay: r.id!, at: Date.now() }); }
  else if (kind === "charge") { const c = EV.list.find((x) => x.id === F.charge)!, r = EV.pay(c.id, a as FuWay, EV.due(c), ""); if (tell(r)) WAITS.push({ kind, id: c.id, pay: r.id!, at: Date.now() }); }
  else if (kind === "food") { const id = `M${EAT.list.length + 1}`; if (tell(EAT.order(id, "me", F.want, F.to))) { WAITS.push({ kind, id, pay: id, at: Date.now() }); F.want = {}; } }
  else if (kind === "order" && b) WAITS.push({ kind, id: a, pay: a, at: Date.now() });
}
const slip = (what: string, amount: number): void => { PAID.push({ at: Date.now(), what, amount }); };
/** The provider answers a moment later (a sample answer here); only that answer starts a pump or pays. */
function answers(): boolean {
  const due = WAITS.filter((w) => S.online && Date.now() - w.at > 1800); if (!due.length) return false; WAITS = WAITS.filter((w) => !due.includes(w));
  for (const w of due) { if (w.kind === "order") { ORD.answered(w.id, !S.fail); const o = ORD.get(w.id); if (o?.state === "paid") slip(orderName(o), o.amount); } else if (w.kind === "food") { EAT.answered(w.id, !S.fail); const m = EAT.get(w.id)!; if (m.state === "paid") slip(mealName(m), m.total); } else if (w.kind === "back") { EAT.answered(w.id, true); const m = EAT.get(w.id)!; slip(t("fu_gave_back"), -m.total); continue; } else { P.confirm(w.pay, !S.fail); if (w.kind === "charge" && !S.fail) { const c = EV.list.find((x) => x.id === w.id)!; slip(`${t("fu_charge")}, ${fvQty(V, EV.given(c), "kwh")}`, c.bill?.total ?? 0); } } if (S.fail) { F.msg = t("fu_y_failed"); F.how = t("fd_try_again"); } } return true;
}
/** The sample pump and charger move on: the pump stops at the amount that was paid or when the tank is full. */
function moves(): boolean {
  const p = F.pump ? P.now_[F.pump]! : null; let any = false;
  if (p?.need && p.state === "filling") { const left = P.mayGive(F.pump), room = Math.min(24_310 - p.qty, left ?? Infinity), give = Math.min(2_730, room), id = F.pump; if (give > 0) P.flow(id, p.from + p.qty + give); if (room - give <= 0) { P.down(id, p.from + p.qty, NO); const f = P.fills.at(-1)!; F.fill = f.id; slip(`${t(FV_GRADE[f.grade]!)}, ${fvQty(V, f.qty, "litre")}`, f.amount); } any = true; }
  const c = EV.list.find((x) => x.id === F.charge); if (c && c.state === "charging") { WH += 34; if (S.ticks % 3 === 0) { EV.meter(c.point, WH); any = true; } } return any;
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "fail", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + deviceChoiceHtml(DM, t) + hardwareNoneHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["station", "choose_pump", "paying", "ready_to_fill", "filling", "filled", "not_paid", "choose_charger", "charging", "charge_to_pay", "charge_paid", "order_fuel", "order_gas", "too_little", "no_orders", "order_placed", "order_accepted", "order_refused", "on_the_way", "order_to_pay", "order_paid", "order_cancelled", "food", "food_to_pay", "food_waiting", "food_paid", "food_ready", "food_handed", "food_back", "food_not_paid", "charger_kept", "receipts", "nearby", "nearby_all", "nearby_way", "offline"], (k) => {
    S.online = true; S.fail = false; seed(); const settle = (): void => { for (const w of WAITS) w.at = 0; answers(); }, u = unitMinor(), gas = (): void => { act("tab:order"); act("kind:gas"); act("place"); };
    if (["choose_pump", "paying", "ready_to_fill", "filling", "filled", "not_paid", "offline"].includes(k)) { act("pump:P1"); act(`money:${50 * u}`); } if (["paying", "ready_to_fill", "filling", "filled", "not_paid"].includes(k)) act("pay:pump:card"); if (["ready_to_fill", "filling", "filled"].includes(k)) settle(); if (k === "not_paid") { S.fail = true; settle(); S.fail = false; }
    if (k === "filling" || k === "filled") { act("site:fill"); for (let i = 0; i < (k === "filled" ? 12 : 3); i++) moves(); }
    if (["choose_charger", "charging", "charge_to_pay", "charge_paid"].includes(k)) act("point:E1"); if (["charging", "charge_to_pay", "charge_paid"].includes(k)) { act("startcharge"); WH = 12_400; EV.meter("E1", WH); } if (k === "charge_to_pay" || k === "charge_paid") act("endcharge"); if (k === "charge_paid") { act("pay:charge:card"); settle(); }
    if (k === "order_fuel" || k === "too_little") { act("tab:order"); act("grade:diesel"); F.qty = k === "too_little" ? "20" : "500"; if (k === "too_little") act("place"); } if (k === "order_gas") { act("tab:order"); act("kind:gas"); act("count:2"); } if (k === "no_orders") act("tab:mine");
    if (["order_placed", "order_accepted", "order_refused", "on_the_way", "order_to_pay", "order_paid", "order_cancelled"].includes(k)) gas(); if (["order_accepted", "on_the_way", "order_to_pay", "order_paid"].includes(k)) act("site:yes"); if (k === "order_refused") act("site:no"); if (k === "order_cancelled") act("cancel:O1");
    if (["on_the_way", "order_to_pay", "order_paid"].includes(k)) act("site:leave"); if (k === "order_to_pay" || k === "order_paid") act("site:bring"); if (k === "order_paid") { act("pay:order:O1:card"); settle(); }
    if (k.startsWith("food") || k === "receipts") { act("tab:food"); if (k !== "food") { act("want:coffee:2"); act("want:sandwich:1"); act("to:P2"); } if (!["food", "food_to_pay"].includes(k)) act("pay:food:card"); if (k === "food_not_paid") { S.fail = true; settle(); S.fail = false; } else if (!["food", "food_to_pay", "food_waiting"].includes(k)) settle(); if (k === "food_ready" || k === "food_handed") act("site:food_make"); if (k === "food_handed") act("site:food_hand"); if (k === "food_back") { act("site:food_no"); settle(); } if (k === "receipts") act("tab:mine"); }
    if (k.startsWith("nearby")) { act("tab:near"); if (k === "nearby_all") act("shut"); if (k === "nearby_way") act("at:S2"); }
    if (k === "charger_kept") { act("point:E1"); act("hold"); }
    if (k === "offline") S.online = false; $("#screen").scrollTop = 0; draw(); if (k.startsWith("nearby")) $("#screen").scrollTop = k === "nearby" ? 0 : 400; if (/charge/.test(k)) $("#screen").scrollTop = 400;
  });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (el.dataset["field"] !== "qty") return; F.qty = plain(el.value).slice(0, 12); const q = document.getElementById("fyQuote"); if (q) q.innerHTML = quoteHtml(); });
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  $("#panel").addEventListener("change", (e) => {
    const el = e.target as HTMLInputElement & HTMLSelectElement; if (DEV.change(el)) return;
    const was = S.country; if (panelChange(el, S, DATA)) panel(); if (S.country !== was) seed(); draw();
  });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); const typing = document.activeElement instanceof HTMLInputElement && !!document.activeElement.closest("#screen"); if (answers() || (moves() && !typing)) draw(); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 380);
  $("#panel").addEventListener("change", () => fitToWidth($("#rig"), S.turn === "sideways" ? 700 : Number($("#rig").dataset["width"]) || 380));
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);

/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
