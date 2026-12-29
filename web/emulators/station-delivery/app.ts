/** LynkStation deliveries (build section 9; STATION UPDATE, master blueprint 88.17, emulator station.delivery). The phone of a driver who brings
 *  fuel and gas: they sign in with their own PIN, load the van, start a delivery, write what the van's meter shows, hand over only on the
 *  customer's own code and take the cash. No name or phone number of a customer is shown. The real rules are ts/src/stationorders.ts. Works
 *  with no connection; only paying on the customer's phone waits for its provider. Sample data only. */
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
import { plainDigits, readUnits } from "../../../ts/src/freetools.js";
import { gvNotes, gvTyped } from "../../../ts/src/gateview.js";
import { LiveStation } from "../../../ts/src/stationlive.js";
import type { FuRes, FuSetup } from "../../../ts/src/stationlive.js";
import { fuRead, fuTyped } from "../../../ts/src/station.js";
import { FuOrders } from "../../../ts/src/stationorders.js";
import type { FuOrder } from "../../../ts/src/stationorders.js";
import { FV_GRADE, FV_ORDER, FV_WHY, fvQty, fvState } from "../../../ts/src/stationview.js";
import type { FvCtx } from "../../../ts/src/stationview.js";

declare const DATA: Build & { brand: { body: string } };
type View = "home" | "order" | "load";
const S: PanelState & { view: View; at: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "home", at: "", ticks: 0 };
/** What the driver typed, and what the phone says back. */
const F: { typed: Record<string, string>; msg: string; how: string; done: string } = { typed: {}, msg: "", how: "", done: "" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each driver signs in with their own PIN, so every delivery and every coin is theirs. 8642 is the
 *  sample duress PIN: the phone looks the same but shows no deliveries, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "d1", name: "Paul", role: "rider", pin: "1357", duress: "8642" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "station-delivery", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engines, with a sample station
const PEOPLE = STAFF.staff.map((p) => ({ id: p.person, role: p.person === "d1" ? "driver" as const : p.role as "owner" | "manager" })), PATH = "/station/deliveries", VAN = "V1";
const now = (): number => Math.floor(Date.now() / 1000);
const me = (): string => GATE.me()?.person ?? "";
const decimals = (): number => { try { return new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
const money = (n: number): string => C.money(n), clock = (s: number): string => C.clock(s * 1000);
const num = (n: number, places: number): string => new Intl.NumberFormat(C.locale(), { minimumFractionDigits: places === 3 ? 2 : 0, maximumFractionDigits: places }).format(n / 10 ** places);
/** A price may have more decimals than money: 1.849. */
const price = (n: number): string => { const d = decimals(); try { return new Intl.NumberFormat(C.locale(), { style: "currency", currency: C.pack().currency, minimumFractionDigits: d, maximumFractionDigits: d + 3 }).format(n / 1000 / 10 ** d); } catch { return String(n / 1000 / 10 ** d); } };
const V: FvCtx = { t, icon, money, price, num };
/** Sample prices in the money of the country chosen, not a real station's. */
const unitMinor = (): number => (decimals() === 0 ? 1000 : 100 * 10 ** (decimals() - 2));
/** The sample customers' own codes; a real one is only ever on the customer's phone. */
const CODES: Record<string, string> = { O1: "402913", O2: "715206", O3: "338150" }, FUELS = ["petrol", "diesel"] as const;
let P = null as unknown as LiveStation, ORD = null as unknown as FuOrders, WAITS: { id: string; at: number }[] = [];
function clear(): void { Object.assign(F, { typed: {}, msg: "", how: "" }); }
function seed(): void {
  const u = unitMinor(), day = Math.floor(now() / 86_400), setup: FuSetup = { id: "S1", unit: "litre", currency: C.pack().currency, cash_step: 1, digits: 9, offset: 0, regulated: false, no_discount: false, pumps: [{ id: "P9", mode: "attendant", nozzles: FUELS.map((grade, i) => ({ id: `P9-${i + 1}`, grade, tank: `T${i + 1}`, meter: 0 })) }], prices: { petrol: 1849 * u, diesel: 1729 * u }, people: PEOPLE };
  P = new LiveStation(setup, "van", now); ORD = new FuOrders(P, { fuel: { diesel: { least: 100_000, most: 2_000_000 }, petrol: { least: 50_000, most: 200_000 } }, gas: [{ id: "12", price: 17 * u, deposit: 40 * u }], fee: 15 * u, free_from: null }); WAITS = []; clear(); F.done = "";
  ORD.place("O1", "c1", "h1", { kind: "fuel", grade: "diesel", qty: 500_000, day }, CODES["O1"]!); ORD.place("O2", "c2", "h2", { kind: "gas", gas: "12", count: 2, empties: 1, day }, CODES["O2"]!); ORD.place("O3", "c3", "h3", { kind: "fuel", grade: "diesel", qty: 800_000, day }, CODES["O3"]!); for (const id of Object.keys(CODES)) ORD.answer(id, true, "m1"); ORD.load(VAN, "P9-2", 900_000, "d1");
}
/** The provider answers a moment later (a sample answer here); only that answer pays. */
function answers(): boolean { const due = WAITS.filter((w) => S.online && Date.now() - w.at > 1500); if (!due.length) return false; WAITS = WAITS.filter((w) => !due.includes(w)); for (const w of due) { ORD.answered(w.id, !S.fail); if (S.fail) { F.msg = t("fu_y_failed"); F.how = t("fd_try_again"); } else F.done = t("fu_paid", { amount: money(ORD.get(w.id)!.amount) }); } return true; }

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [{ id: "home", kind: "action", title: t("fu_deliveries"), act: "view:home" }, ...(GATE.limited ? [] : [...ORD.stops(VAN).map((x): Entry => ({ id: x.id, kind: "action", title: name(x), act: `order:${x.id}` })), { id: "load", kind: "action", title: t("fu_v_load"), act: "view:load" } as Entry])],
  account: () => sampleAccount(t, GATE.role() || "rider", ["rider", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});
const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
const says = (): string => `${F.done ? noticeHtml(t, { level: "success", text: F.done }) : ""}${F.msg ? noticeHtml(t, { level: "error", text: F.msg, how: F.how || t("fd_type_again") }) : ""}`;
const box = (id: string, label: string, hint: string): string => `<label class="field" for="h_${id}"><span>${esc(label)}</span><input id="h_${id}" data-field="${id}" value="${esc(F.typed[id] ?? "")}" placeholder="${esc(hint)}" inputmode="decimal" autocomplete="off"></label>`;
const name = (o: FuOrder): string => t("fu_v_order", { n: o.id.slice(1) }), what = (o: FuOrder): string => (o.kind === "fuel" ? `${t(FV_GRADE[o.grade!]!)} · ${fvQty(V, o.given || o.qty, "litre")}` : `${t("fu_cyl", { kg: o.gas ?? "" })} · ${t("fu_v_cylinders", { n: o.given || o.count })}`);
function home(): string {
  if (GATE.limited) return `<h2>${esc(t("fu_deliveries"))}</h2>`; const v = ORD.vans[VAN] ?? {}, in_ = FUELS.filter((g) => v[g]);
  return `<h2>${esc(t("fu_deliveries"))}</h2>${says()}<div class="mcard"><h3>${esc(t("fu_v_van"))}</h3>${in_.length ? `<ul class="facts">${in_.map((g) => `<li><span>${esc(t(FV_GRADE[g]!))}</span><bdi>${esc(fvQty(V, v[g]!, "litre"))}</bdi></li>`).join("")}</ul>` : `<p>${esc(t("fu_v_empty_van"))}</p>`}<div class="stack"><button class="secondary" data-act="view:load">${esc(t("fu_v_load"))}</button></div></div>${ORD.stops(VAN).length ? `<ul class="points">${ORD.stops(VAN).map((x) => `<li><div><strong>${esc(name(x))}</strong><span class="sub">${esc(what(x))}</span>${fvState(V, FV_ORDER[x.state]!)}</div><button class="secondary" data-act="order:${esc(x.id)}">${esc(t("fu_open"))}</button></li>`).join("")}</ul>` : `<p>${esc(t("fu_v_none"))}</p>`}`;
}
const loadView = (): string => `${backLink()}<h2>${esc(t("fu_v_load"))}</h2>${says()}<div class="mcard">${FUELS.map((g) => box(g, `${t("fu_v_loaded", { fuel: t(FV_GRADE[g]!) })} (${unitWord()})`, num(500_000, 3))).join("")}<div class="stack"><button class="primary" data-act="load">${esc(t("fu_v_load"))}</button></div></div>`;
const unitWord = (): string => fvQty(V, 0, "litre").replace(/[\p{Nd}.,٫٬\s]/gu, "");
function orderView(): string {
  const o = ORD.get(S.at)!, d = decimals(), g = readUnits(F.typed["given"] ?? "", d), left = 5 - o.tries;
  const body = o.state === "accepted" ? `<div class="stack"><button class="primary" data-act="leave">${esc(t("fu_v_leave"))}</button></div>`
    : o.state === "on_the_way" ? `${o.kind === "fuel" ? `${box("from", t("fu_v_from"), num(120_000, 3))}${box("to", t("fu_v_to"), num(120_000 + o.qty, 3))}` : `${box("full", t("fu_v_full"), num(o.count, 0))}${box("empty", t("fu_v_empties"), num(o.empties, 0))}`}${box("code", t("fu_v_code"), "")}${o.tries ? `<p class="note">${esc(t("fu_v_left", { n: left }))}</p>` : ""}<div class="stack">${left > 0 ? `<button class="primary" data-act="hand">${esc(t("fu_v_hand"))}</button>` : GATE.role() === "manager" || GATE.role() === "owner" ? `<button class="primary" data-act="again">${esc(t("fu_v_again"))}</button>` : ""}</div>`
    : o.state === "delivered" ? `<p>${esc(o.kind === "fuel" ? t("fu_v_ticket", { qty: fvQty(V, o.given, "litre") }) : t("fu_v_cylinders", { n: o.given }))}</p><p class="due"><bdi>${esc(t("fu_v_due", { amount: money(o.amount) }))}</bdi></p>${WAITS.some((w) => w.id === o.id) ? `<p>${chip("sent")} ${esc(t("waiting_partner"))}</p>` : `<div class="mopts" role="group" aria-label="${esc(t("tendered"))}">${gvNotes(o.amount).map((n) => `<button data-act="given:${n}" aria-pressed="${g === n}">${esc(money(n))}</button>`).join("")}</div>${box("given", t("tendered"), gvTyped(o.amount, d))}<p class="note" id="hBack">${esc(g !== null && g > o.amount ? t("ga_give_back", { amount: money(g - o.amount) }) : "")}</p><div class="stack"><button class="primary" data-act="cash">${esc(t("ga_take_cash"))}</button>${S.online ? `<button class="secondary" data-act="phone">${esc(t("fu_v_phone"))}</button>` : ""}</div>`}` : "";
  return `${backLink()}<h2>${esc(name(o))}</h2>${says()}<div class="mcard">${fvState(V, FV_ORDER[o.state]!)}<p>${esc(what(o))}</p>${body}</div>`;
}

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "station.delivery", "Delivery phone", { short_side: 390, touch: true, camera: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** The driver's phone has a touch screen or a keypad with no touch (catalog/devices.v1.json: the staff phone); the panel chooses. */
const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the deliveries, one delivery and loading the van; Lock clears them. */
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
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${body()}</div>${DSH.overlay()}`; }
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function body(): string { if (GATE.limited) { S.view = "home"; S.at = ""; } return S.view === "order" && ORD.get(S.at) ? orderView() : S.view === "load" ? loadView() : home(); }
function go(v: View, at = ""): void { clear(); S.view = v; S.at = at; }
const tell = (r: FuRes): boolean => { if (r.ok) return true; F.msg = t(FV_WHY[r.why ?? ""] ?? "fu_w_reading"); F.how = t(r.why === "fu_why_code_locked" || r.why === "fu_why_role" ? "fd_ask_manager" : r.why === "fu_why_van" ? "fu_v_load" : "fd_type_again"); return false; };
const wrong = (word: string): void => { F.msg = t(word); F.how = t("fd_type_again"); };
const amount = (id: string): number | null => readUnits(F.typed[id] ?? "", decimals()), qty = (id: string, places = 3): number | null => fuRead(F.typed[id] ?? "", places, C.locale());
function act(a: string): void {
  const [k = "", v = ""] = a.split(":");
  if (GATE.act(a)) { if (!GATE.open) go("home"); return; }
  if (k === "back") { back(); return; }
  if (GATE.limited) { draw(); return; }
  F.done = ""; F.msg = ""; F.how = ""; const o = ORD.get(S.at);
  if (k === "view") go(v === "load" ? "load" : "home"); else if (k === "order") go("order", v);
  else if (k === "load") { const some = FUELS.map((g, i) => ({ nz: `P9-${i + 1}`, n: qty(g), typed: (F.typed[g] ?? "").trim() })).filter((x) => x.typed); if (!some.length || some.some((x) => !x.n)) wrong("fu_w_reading"); else if (some.every((x) => tell(ORD.load(VAN, x.nz, x.n!, me())))) go("home"); }
  else if (k === "leave" && o) tell(ORD.leave(o.id, VAN, me()));
  else if (k === "hand" && o) { const f = qty("from"), to = qty("to"), full = qty("full", 0), empty = qty("empty", 0); if (o.kind === "fuel" ? f === null || to === null : full === null || empty === null) wrong("fu_w_reading"); else if (tell(ORD.deliver(o.id, plainDigits(F.typed["code"] ?? "").trim(), me(), o.kind === "fuel" ? { from: f!, to: to! } : { count: full!, empties: empty! }))) clear(); }
  else if (k === "again" && o) tell(ORD.again(o.id, me()));
  else if (k === "given") F.typed["given"] = gvTyped(Number(v), decimals());
  else if (k === "cash" && o) { const g = (F.typed["given"] ?? "").trim() ? amount("given") : o.amount; if (g === null) wrong("ga_bad_amount"); else if (g < o.amount) wrong("ga_short"); else { const r = ORD.cash(o.id, g, me()); if (tell(r)) { go("home"); F.done = [t("fu_paid", { amount: money(o.amount) }), r.change ? t("ga_give_back", { amount: money(r.change) }) : ""].filter(Boolean).join(" "); } } }
  else if (k === "phone" && o) WAITS.push({ id: o.id, at: Date.now() });
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(DM.touch() ? ["online", "country", "dark", "lang", "turn"] : ["online", "country", "dark", "lang"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "deliveries", "load_van", "start_delivery", "not_enough", "fuel_there", "wrong_code", "code_locked", "fuel_to_pay", "too_little", "gas_there", "gas_to_pay", "paying_by_phone", "paid", "none_left"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); go("home"); draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); go("home"); const fuel = ["fuel_there", "wrong_code", "code_locked", "fuel_to_pay", "too_little", "paying_by_phone", "paid"].includes(k), gas = k.startsWith("gas_"), read = (): void => { Object.assign(F.typed, { from: fuTyped(120_000, 3, C.locale()), to: fuTyped(618_500, 3, C.locale()), full: "2", empty: "1", code: CODES[S.at]! }); };
      if (k === "load_van") act("view:load"); if (k === "start_delivery") act("order:O1"); if (k === "not_enough") { act("order:O1"); act("leave"); act("order:O3"); act("leave"); } if (fuel || gas) { act(gas ? "order:O2" : "order:O1"); act("leave"); }
      if (k === "wrong_code" || k === "code_locked") for (let i = 0; i < (k === "code_locked" ? 6 : 1); i++) { read(); F.typed["code"] = "000000"; act("hand"); }
      if (["fuel_to_pay", "too_little", "gas_to_pay", "paying_by_phone", "paid"].includes(k)) { read(); act("hand"); } if (k === "too_little") { F.typed["given"] = "1"; act("cash"); } if (k === "paying_by_phone") act("phone"); if (k === "paid") act("cash");
      if (k === "none_left") { for (const x of ORD.list) x.state = "paid"; }
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const f = el.dataset["field"] ?? ""; if (!f) return; F.typed[f] = plain(el.value).slice(0, 24); const o = ORD.get(S.at), b = document.getElementById("hBack"); if (f === "given" && o && b) { const n = amount("given"); b.textContent = n !== null && n > o.amount ? t("ga_give_back", { amount: money(n - o.amount) }) : ""; } });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    const was = S.country; if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (S.country !== was) { seed(); go("home"); } draw(); if (c.dataset["ctl"] === "turn") (window as unknown as { __refit: () => void }).__refit(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (answers() || GATE.tick()) draw(); }, 400);
  const base = Number($("#rig").dataset["width"]) || 400;
  (window as unknown as { __refit: () => void }).__refit = () => { const r = $("#rig"); document.documentElement.style.setProperty("--fit", String(Math.min(1, (r.clientWidth - 8) / (S.turn === "sideways" ? 800 : base)))); };
  addEventListener("resize", () => (window as unknown as { __refit: () => void }).__refit());
  (window as unknown as { __refit: () => void }).__refit();
}
void fitToWidth;
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
