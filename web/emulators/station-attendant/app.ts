/** LynkStation attendant (build section 9; STATION UPDATE, master blueprint 88.3, 88.8 and 88.11, emulator station.attendant). The handheld an
 *  attendant carries: they sign in with their own PIN, open their shift with the meters, let a pump fill, take cash or mobile money at the
 *  pump, put cash in the safe, sell and take back gas cylinders, and close the shift. The emergency stop is one tap and needs no PIN. The real
 *  engines are ts/src/stationlive.ts and stationstock.ts. Works with no connection; only mobile money waits for its provider. Sample data only. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, panelChange, panelHtml, plain, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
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
import { readUnits } from "../../../ts/src/freetools.js";
import { gvNotes, gvTyped } from "../../../ts/src/gateview.js";
import { LiveStation } from "../../../ts/src/stationlive.js";
import type { FuFill, FuRes, FuSetup } from "../../../ts/src/stationlive.js";
import { fuRead, fuTyped } from "../../../ts/src/station.js";
import { FuCylinders, FuShifts } from "../../../ts/src/stationstock.js";
import type { FuShift } from "../../../ts/src/stationstock.js";
import { FV_GRADE, FV_WHY, fvFill, fvPumpLook, fvPumpTile, fvQty, fvState } from "../../../ts/src/stationview.js";
import type { FvCtx } from "../../../ts/src/stationview.js";

declare const DATA: Build & { brand: { body: string } };
type View = "home" | "pump" | "shift" | "gas" | "cylinder";
const S: PanelState & { view: View; at: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "home", at: "", ticks: 0 };
/** What the attendant typed, and what the handheld says back. */
const F: { typed: Record<string, string>; fill: string; msg: string; how: string; done: string; warn: string } = { typed: {}, fill: "", msg: "", how: "", done: "", warn: "" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each attendant signs in with their own PIN, so every fill and every coin is theirs. 8642 is the
 *  sample duress PIN: the handheld looks the same but shows no pumps, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "a1", name: "Paul", role: "cashier", pin: "1357", duress: "8642" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "station-attendant", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engines, with a sample station
const PEOPLE = STAFF.staff.map((p) => ({ id: p.person, role: p.person === "a1" ? "attendant" as const : p.role as "owner" | "manager" })), PATH = "/station/attendant", HOUR = 3600;
let SHIFT = 0;                                                     // the sample shift began earlier today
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
const PUMPS = ["P1", "P2"], FUELS = ["petrol", "diesel"] as const;
let P = null as unknown as LiveStation, SHIFTS = null as unknown as FuShifts, CYLS = null as unknown as FuCylinders, WAITS: { pay: string; amount: number; at: number }[] = [], FILLING = new Map<string, { nozzle: string; want: number; no: number }>(), NO = 0;
const nozzleOf = (pump: string, i: number): string => `${pump}-${i + 1}`;
function clear(): void { Object.assign(F, { typed: {}, fill: "", msg: "", how: "" }); }
const mine = (): FuShift | undefined => SHIFTS.list.find((x) => x.to === null);
const metersNow = (): Record<string, number> => Object.fromEntries(PUMPS.flatMap((p) => FUELS.map((_, i) => [nozzleOf(p, i), P.meters[nozzleOf(p, i)]!])));
function filled(pump: string, i: number, qty: number): FuFill { const nz = nozzleOf(pump, i), m = P.meters[nz]!; NO += 1; P.authorise(pump, "a1"); P.up(pump, nz, m, NO); P.down(pump, m + qty, NO); return P.unpaid(pump).at(-1)!; }
function seed(): void {
  const u = unitMinor(), setup: FuSetup = { id: "S1", unit: "litre", currency: C.pack().currency, cash_step: 1, digits: 9, offset: 0, regulated: false, no_discount: false, pumps: PUMPS.map((id) => ({ id, mode: "attendant", nozzles: FUELS.map((grade, i) => ({ id: nozzleOf(id, i), grade, tank: `T${i + 1}`, meter: 20_450_000 + i * 8_000_000 })) })), prices: { petrol: 1849 * u, diesel: 1729 * u }, people: PEOPLE };
  WAITS = []; FILLING = new Map(); NO = 0; clear(); F.done = ""; F.warn = ""; SHIFT = -4 * HOUR; P = new LiveStation(setup, "hand", now); SHIFTS = new FuShifts(P); CYLS = new FuCylinders(P, [{ id: "6", price: 9 * u, deposit: 25 * u }, { id: "12", price: 17 * u, deposit: 40 * u }]);
  const year = 365 * 24 * HOUR; for (const [no, kind, from] of [["4101", "12", 3], ["4102", "12", 2], ["4103", "6", 4], ["4104", "12", -1], ["4105", "6", 3]] as const) CYLS.add(no, kind, "full", now() + from * year, "m1"); CYLS.sell("4102", "a1"); 
  SHIFTS.open("a1", metersNow()); SHIFT = -2 * HOUR; for (const [p, i, q] of [["P1", 0, 31_200], ["P2", 1, 44_800], ["P1", 1, 25_000]] as const) { const f = filled(p, i, q); P.pay(f.id, "cash", P.due(f), "a1"); } SHIFT = -300; filled("P2", 0, 18_650); SHIFT = 0;
}
/** The sample driver at a pump that may fill: lifts the nozzle and fills. */
function drivers(): boolean {
  let any = false;
  for (const id of PUMPS) { const p = P.now_[id]!, d = FILLING.get(id);
    if (!d && p.held && p.state === "free") { const nz = nozzleOf(id, 0); NO += 1; FILLING.set(id, { nozzle: nz, want: 24_310, no: NO }); P.up(id, nz, P.meters[nz]!, NO); any = true; }
    else if (d) { any = true; if (p.state === "stopped") { P.down(id, p.from + p.qty, d.no); FILLING.delete(id); continue; } const give = Math.min(2_730, d.want - p.qty); if (give > 0) P.flow(id, p.from + p.qty + give); else { P.down(id, p.from + p.qty, d.no); FILLING.delete(id); } } }
  return any;
}
/** The mobile money provider answers a moment later (a sample answer here); only that answer pays. */
function answers(): boolean { const due = WAITS.filter((w) => S.online && Date.now() - w.at > 1500); if (!due.length) return false; WAITS = WAITS.filter((w) => !due.includes(w)); for (const w of due) { P.confirm(w.pay, !S.fail); if (!S.fail) F.done = t("fu_paid", { amount: money(w.amount) }); else { F.msg = t("fu_mobile_failed"); F.how = t("fd_try_again"); } } return true; }

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [{ id: "home", kind: "action", title: t("fu_yard"), act: "view:home" }, ...(GATE.limited ? [] : [...PUMPS.map((id, n): Entry => ({ id, kind: "action", title: t("fu_pump", { n: n + 1 }), act: `pump:${id}` })), { id: "shift", kind: "action", title: t("fu_my_shift"), act: "view:shift" } as Entry, { id: "gas", kind: "action", title: t("fu_gas"), act: "view:gas" } as Entry])],
  account: () => sampleAccount(t, GATE.role() || "cashier", ["cashier", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});
const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
/** One tap, always there, never behind a PIN. */
const stopped = (): number => (PUMPS.every((id) => P.now_[id]!.state === "stopped") ? P.stops.at(-1)?.t ?? 0 : 0);
const stopBar = (): string => `<div class="foot">${stopped() ? noticeHtml(t, { level: "warning", text: t("fu_stopped_since", { time: clock(stopped()) }), ...(GATE.open && GATE.role() !== "cashier" ? { fix: { act: "goon", label: t("fu_go_on") } } : { how: t("fd_ask_manager") }) }) : `<button class="stopall" data-act="stopall">${icon("ui-warning")}${esc(t("fu_stop_all"))}</button>`}</div>`;
const says = (): string => `${F.done ? noticeHtml(t, { level: "success", text: F.done }) : ""}${F.msg ? noticeHtml(t, { level: "error", text: F.msg, how: F.how || t("fd_type_again") }) : ""}`;
const box = (id: string, label: string, hint: string): string => `<label class="field" for="h_${id}"><span>${esc(label)}</span><input id="h_${id}" data-field="${id}" value="${esc(F.typed[id] ?? "")}" placeholder="${esc(hint)}" inputmode="decimal" autocomplete="off"></label>`;
const nzName = (pump: string, i: number): string => t("fu_meter_of", { n: PUMPS.indexOf(pump) + 1, fuel: t(FV_GRADE[FUELS[i]!]!) });
function home(): string {
  if (GATE.limited) return `<h2>${esc(t("fu_yard"))}</h2>`; const h = mine();
  return `<h2>${esc(t("fu_yard"))}</h2>${says()}${h ? "" : noticeHtml(t, { level: "info", text: t("fu_shift_first") })}<div class="fv-yard">${PUMPS.map((id, i) => fvPumpTile(V, P, id, i + 1, `pump:${id}`)).join("")}</div><div class="stack"><button class="secondary" data-act="view:shift">${icon("ui-clock")} ${esc(t("fu_my_shift"))}</button><button class="secondary" data-act="view:gas">${esc(t("fu_gas"))}</button></div>`;
}
function payHtml(f: FuFill): string {
  const waits = WAITS.find((w) => f.pays.some((p) => p.id === w.pay)), due = P.due(f), d = decimals(), g = readUnits(F.typed["given"] ?? "", d);
  if (waits) return `<div class="mcard">${fvFill(V, P, f)}<p>${chip("sent")} ${esc(t("waiting_partner"))}</p></div>`;
  return F.fill !== f.id ? `<div class="mcard">${fvFill(V, P, f)}<div class="stack"><button class="primary" data-act="cash:${esc(f.id)}">${esc(t("method_cash"))}</button>${S.online && C.methodOk("mobile_money", S.realUser) ? `<button class="secondary" data-act="mobile:${esc(f.id)}">${esc(t("fu_take_mobile"))}</button>` : ""}<button class="secondary" data-act="off:${esc(f.id)}">${esc(t("fu_drive_off"))}</button></div></div>`
    : `<div class="mcard">${fvFill(V, P, f)}${says()}<div class="mopts" role="group" aria-label="${esc(t("tendered"))}">${gvNotes(due).map((n) => `<button data-act="given:${n}" aria-pressed="${g === n}">${esc(money(n))}</button>`).join("")}</div>${box("given", t("tendered"), gvTyped(due, d))}<p class="note" id="hBack">${esc(g !== null && g > due ? t("ga_give_back", { amount: money(g - due) }) : "")}</p><div class="stack"><button class="primary" data-act="take:${esc(f.id)}">${esc(t("ga_take_cash"))}</button></div></div>`;
}
function pumpView(): string {
  const id = S.at, p = P.now_[id]!, n = PUMPS.indexOf(id) + 1, free = p.state === "free" && !p.held;
  return `${backLink()}<h2>${esc(t("fu_pump", { n }))}</h2>${F.fill ? "" : says()}<div class="mcard" aria-live="polite">${fvState(V, fvPumpLook(P, id))}${p.state === "filling" ? `<p class="due"><bdi>${esc(money(P.running(id)))}</bdi></p><p>${esc(fvQty(V, p.qty, P.s.unit))}</p>` : ""}<div class="stack">${free && mine() ? `<button class="${P.unpaid(id).length ? "secondary" : "primary"}" data-act="let">${esc(t("fu_let"))}</button>` : free ? `<p>${esc(t("fu_shift_first"))}</p><button class="primary" data-act="view:shift">${esc(t("fu_my_shift"))}</button>` : p.state === "stopped" ? "" : `<button class="secondary" data-act="stopone">${esc(t("fu_stop_pump"))}</button>`}</div></div>${P.unpaid(id).map(payHtml).join("")}`;
}
/** What was paid in another way in this shift: it is never cash. */
const others = (h: FuShift): number => P.fills.filter((f) => f.t >= h.from).flatMap((f) => f.pays).filter((p) => p.state === "paid" && p.way !== "cash").reduce((a, p) => a + p.amount, 0);
function shiftView(): string {
  const h = mine(), last = SHIFTS.list.at(-1), d = decimals(), meters = PUMPS.map((p) => FUELS.map((_, i) => box(nozzleOf(p, i), nzName(p, i), num(P.meters[nozzleOf(p, i)]!, 3))).join("")).join("");
  const sum = !h && last ? `<div class="mcard"><h3>${esc(t("fu_shift_close"))}</h3><ul class="facts">${([["fu_total_sold", last.total], ["fu_cash_due", last.cash_due], ["fu_cash_here", last.cash_due + last.diff]] as const).map(([w, n]) => `<li><span>${esc(t(w))}</span><bdi>${esc(money(n))}</bdi></li>`).join("")}</ul><p>${icon(last.diff ? "ui-warning" : "ui-check")} ${esc(last.diff ? t("fu_cash_diff", { amount: money(last.diff) }) : t("fu_cash_ok"))}</p></div>` : "";
  if (!h) return `${backLink()}<h2>${esc(t("fu_my_shift"))}</h2>${says()}${sum}<div class="mcard"><h3>${esc(t("fu_shift_open"))}</h3>${meters}<div class="stack"><button class="primary" data-act="open">${esc(t("fu_shift_open"))}</button></div></div>`;
  return `${backLink()}<h2>${esc(t("fu_my_shift"))}</h2>${says()}<div class="mcard"><p>${icon("ui-clock")} ${esc(t("fu_shift_since", { time: clock(h.from) }))}</p>${h.drops.length ? `<p>${esc(t("fu_dropped", { amount: money(h.drops.reduce((a, n) => a + n, 0)) }))}</p>` : ""}${box("drop", t("fu_cash_drop"), gvTyped(100 * unitMinor(), d))}<div class="stack"><button class="secondary" data-act="drop">${esc(t("fu_drop"))}</button></div></div><div class="mcard"><h3>${esc(t("fu_shift_close"))}</h3>${meters}${box("cash", t("fu_cash_counted"), gvTyped(100 * unitMinor(), d))}${others(h) ? `<p>${esc(t("fu_other_ways", { amount: money(others(h)) }))}</p>` : ""}<div class="stack"><button class="primary" data-act="close">${esc(t("fu_shift_close"))}</button></div></div>`;
}
const cylName = (no: string): string => `${t("fu_cyl", { kg: CYLS.all.get(no)!.kind })} · ${t("fu_cyl_no", { no })}`;
const cylState = (no: string): string => { const c = CYLS.all.get(no)!; return c.state === "with_customer" ? fvState(V, { word: "fu_cyl_out", icon: "ui-user", tone: "busy" }) : CYLS.expired(c) ? fvState(V, { word: "fu_cyl_expired", icon: "ui-close", tone: "stop" }) : c.state === "full" ? fvState(V, { word: "fu_cyl_full", icon: "ui-check", tone: "calm" }) : fvState(V, { word: "fu_cyl_empty", icon: "ui-minus", tone: "calm" }); };
const gasView = (): string => `${backLink()}<h2>${esc(t("fu_gas"))}</h2>${says()}<ul class="points">${[...CYLS.all.keys()].map((no) => `<li><div><strong>${esc(cylName(no))}</strong>${cylState(no)}</div><button class="secondary" data-act="cylinder:${esc(no)}">${esc(t("fu_open"))}</button></li>`).join("")}</ul>`;
function cylinderView(): string {
  const no = S.at, c = CYLS.all.get(no)!, k = CYLS.kinds.find((x) => x.id === c.kind)!, out = [...CYLS.all.values()].filter((x) => x.state === "with_customer"), ok = c.state === "full" && !CYLS.expired(c);
  return `${backLink()}<h2>${esc(cylName(no))}</h2>${says()}<div class="mcard">${cylState(no)}<p class="due"><bdi>${esc(money(k.price))}</bdi></p><p>${esc(t("fu_deposit", { amount: money(c.state === "with_customer" ? c.paid : k.deposit) }))}</p>${ok ? `<div class="stack"><button class="primary" data-act="sell:">${esc(t("fu_cyl_new"))}</button></div>` : c.state === "with_customer" ? `<div class="stack"><button class="secondary" data-act="home:">${esc(t("fu_cyl_back"))}</button></div>` : ""}</div>${ok && out.length ? `<div class="mcard"><h3>${esc(t("fu_cyl_swap"))}</h3><p>${esc(t("fu_cyl_which"))}</p><div class="stack">${out.map((x) => `<button class="secondary" data-act="sell:${esc(x.serial)}">${esc(cylName(x.serial))}</button>`).join("")}</div></div>` : ""}`;
}

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "station.attendant", "Station handheld", { short_side: 390, touch: true, camera: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** The handheld has a touch screen or a keypad with no touch (catalog/devices.v1.json: the staff phone); the panel chooses. */
const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the pumps, one pump, the shift and the cylinders; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: "home", path: PATH, step: S.view === "home" ? undefined : S.view } : null),
    state: S, keys: ["view", "at"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "phone" });
}
function back(): void { clear(); if (TRAIL?.canBack()) TRAIL.back(); else { S.view = "home"; S.at = ""; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  const turned = DM.touch() ? S.turn ?? "upright" : "upright";      // TURN UPDATE 76.8: the phone is tried both ways
  document.querySelector(".phone")?.setAttribute("data-turn", turned);
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: DM.touch() ? "phone.touch" : "phone.keypad", width: 390, height: 844 })));
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-pos")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${stopBar()}${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${body()}</div>${stopBar()}${DSH.overlay()}`; }
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function body(): string {
  if (GATE.limited) { S.view = "home"; S.at = ""; }
  return S.view === "pump" && PUMPS.includes(S.at) ? pumpView() : S.view === "shift" ? shiftView() : S.view === "gas" ? gasView() : S.view === "cylinder" && CYLS.all.has(S.at) ? cylinderView() : home();
}
function go(v: View, at = ""): void { clear(); S.view = v; S.at = at; }
const tell = (r: FuRes): boolean => { if (r.ok) return true; F.msg = t(FV_WHY[r.why ?? ""] ?? "fu_w_busy"); F.how = t(r.why === "fu_why_reading" || r.why === "fu_why_amount" ? "fd_type_again" : "fd_ask_manager"); return false; };
const wrong = (word: string): void => { F.msg = t(word); F.how = t("fd_type_again"); };
const amount = (id: string): number | null => readUnits(F.typed[id] ?? "", decimals());
/** Every meter as typed; one that is missing or cannot be read is never made up. */
function typedMeters(): Record<string, number> | null { const out: Record<string, number> = {}; for (const p of PUMPS) for (let i = 0; i < FUELS.length; i++) { const id = nozzleOf(p, i), n = fuRead(F.typed[id] ?? "", 3, C.locale()); if (n === null) return null; out[id] = n; } return out; }
function act(a: string): void {
  const [k = "", ...more] = a.split(":"), v = more.join(":");
  if (k === "stopall") { P.stop(null, GATE.open ? me() : ""); draw(); return; }      // never asks for a PIN, signed in or not
  if (GATE.act(a)) { if (!GATE.open) go("home"); return; }
  if (k === "back") { back(); return; }
  if (GATE.limited) { draw(); return; }
  F.done = ""; F.msg = ""; F.how = "";
  if (k === "view") go(v as View); else if (k === "pump") go("pump", v); else if (k === "cylinder") go("cylinder", v);
  else if (k === "goon") P.goOn(me()); else if (k === "let") tell(P.authorise(S.at, me())); else if (k === "stopone") P.stop(S.at, me());
  else if (k === "cash") { F.fill = v; F.typed = {}; } else if (k === "given") F.typed["given"] = gvTyped(Number(v), decimals());
  else if (k === "take") { const f = P.fills.find((x) => x.id === v)!, due = P.due(f), g = (F.typed["given"] ?? "").trim() ? amount("given") : due; if (g === null) wrong("ga_bad_amount"); else if (g < due) wrong("ga_short"); else if (tell(P.pay(v, "cash", due, me(), g))) { clear(); F.done = [t("fu_paid", { amount: money(due) }), g > due ? t("ga_give_back", { amount: money(g - due) }) : ""].filter(Boolean).join(" "); } }
  else if (k === "mobile") { const n = P.due(P.fills.find((x) => x.id === v)!), r = P.pay(v, "mobile_money", n, me()); if (tell(r)) WAITS.push({ pay: r.id!, amount: n, at: Date.now() }); }
  else if (k === "off") { if (tell(P.driveOff(v, me()))) F.done = t("fu_drive_off_done"); }
  else if (k === "open" || k === "close") { const m = typedMeters(), h = mine(); if (!m) wrong("fu_w_reading"); else if (k === "open") { if (tell(SHIFTS.open(me(), m))) go("home"); } else { const c = amount("cash"); if (c === null) wrong("ga_bad_amount"); else if (h && tell(SHIFTS.close(h.id, m, c, others(h), me()))) clear(); } }
  else if (k === "drop") { const n = amount("drop"), h = mine(); if (!n) wrong("ga_bad_amount"); else if (h && tell(SHIFTS.drop(h.id, n, me()))) F.typed = {}; }
  else if (k === "sell") { const r = CYLS.sell(S.at, me(), v || null); if (tell(r)) { go("gas"); F.done = t("fu_cyl_sold", { amount: money(r.pay ?? 0) }); } } else if (k === "home") { const r = CYLS.giveBack(S.at, me()); if (tell(r)) { go("gas"); F.done = t("fu_cyl_returned", { amount: money(r.pay ?? 0) }); } }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(DM.touch() ? ["online", "country", "dark", "lang", "turn"] : ["online", "country", "dark", "lang"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "pumps", "pump_free", "pump_filling", "pump_to_pay", "cash_change", "too_little", "mobile_waiting", "shift", "wrong_meter", "shift_right", "shift_differs", "no_shift", "cylinders", "cylinder_full", "cylinder_out", "cylinder_too_old", "cylinder_sold", "all_stopped"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); go("home"); draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); go("home"); const d = decimals(), read = (): void => { for (const [id, n] of Object.entries(metersNow())) F.typed[id] = fuTyped(n, 3, C.locale()); }, due = (): string => P.unpaid("P2")[0]!.id, end = (more: number): void => { const h = mine()!, cash = P.takings()["cash"] ?? 0, u = P.unpaid("P2")[0]!; P.pay(u.id, "cash", P.due(u), me()); act("view:shift"); read(); F.typed["cash"] = gvTyped(cash + u.amount + more, d); void h; act("close"); };
      if (k === "pump_free" || k === "pump_filling") act("pump:P1"); if (k === "pump_filling") { act("let"); drivers(); drivers(); drivers(); } if (["pump_to_pay", "cash_change", "too_little", "mobile_waiting"].includes(k)) act("pump:P2");
      if (k === "cash_change" || k === "too_little") { act(`cash:${due()}`); F.typed["given"] = gvTyped((k === "too_little" ? 1 : 100) * unitMinor(), d); } if (k === "too_little") act(`take:${due()}`); if (k === "mobile_waiting") act(`mobile:${due()}`);
      if (k === "shift" || k === "wrong_meter") act("view:shift"); if (k === "wrong_meter") act("close"); if (k === "shift_right" || k === "shift_differs") end(k === "shift_right" ? 0 : -5 * unitMinor()); if (k === "no_shift") { end(0); act("view:home"); }
      if (k === "cylinders") act("view:gas"); if (k === "cylinder_full" || k === "cylinder_sold") act("cylinder:4101"); if (k === "cylinder_out") act("cylinder:4102"); if (k === "cylinder_too_old") act("cylinder:4104"); if (k === "cylinder_sold") act("sell:4102"); if (k === "all_stopped") act("stopall");
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const f = el.dataset["field"] ?? ""; if (!f) return; F.typed[f] = plain(el.value).slice(0, 24); const u = P.fills.find((x) => x.id === F.fill), b = document.getElementById("hBack"); if (f === "given" && u && b) { const n = amount("given"), due = P.due(u); b.textContent = n !== null && n > due ? t("ga_give_back", { amount: money(n - due) }) : ""; } });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    const was = S.country; if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (S.country !== was) { seed(); go("home"); } draw(); if (c.dataset["ctl"] === "turn") (window as unknown as { __refit: () => void }).__refit(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); P.tick(); const moved = drivers(), typing = document.activeElement instanceof HTMLInputElement && !!document.activeElement.closest("#screen"); if (answers() || GATE.tick() || (moved && !typing && GATE.open && (S.view === "home" || S.view === "pump"))) draw(); }, 400);
  const base = Number($("#rig").dataset["width"]) || 400;
  (window as unknown as { __refit: () => void }).__refit = () => { const r = $("#rig"); document.documentElement.style.setProperty("--fit", String(Math.min(1, (r.clientWidth - 8) / (S.turn === "sideways" ? 800 : base)))); };
  addEventListener("resize", () => (window as unknown as { __refit: () => void }).__refit());
  (window as unknown as { __refit: () => void }).__refit();
}
void fitToWidth;
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
