/** LynkStation network (build section 9; STATION UPDATE, master blueprint 88.12 and 88.14, emulator station.network). The head office of many
 *  stations: their prices, tanks and sales side by side, one new price for all of them, which a station without internet gets when it is
 *  back, and the month closed only when every tank is checked. Dealers set their own prices. The real rules are ts/src/stationlive.ts
 *  FuNetwork and ts/src/stationbasket.ts FuHeadOffice. Sample data only. */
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
import { FuNetwork, LiveStation } from "../../../ts/src/stationlive.js";
import type { FuRes, FuSetup } from "../../../ts/src/stationlive.js";
import { FuTanks } from "../../../ts/src/stationstock.js";
import { fuAmount, fuFarPrice, fuReadPrice, fuTyped } from "../../../ts/src/station.js";
import type { FuGrade } from "../../../ts/src/station.js";
import { FuHeadOffice } from "../../../ts/src/stationbasket.js";
import type { FuBranch } from "../../../ts/src/stationbasket.js";
import { FuOrders } from "../../../ts/src/stationorders.js";
import type { FuOrder } from "../../../ts/src/stationorders.js";
import { FV_ORDER, FV_GRADE, FV_WHY, fvPer, fvQty, fvState } from "../../../ts/src/stationview.js";
import type { FvCtx } from "../../../ts/src/stationview.js";

declare const DATA: Build & { brand: { body: string } };
type View = "stations" | "prices" | "orders" | "month";
const S: PanelState & { view: View; ticks: number } = { online: true, fail: false, type: "shop", tier: "max", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "stations", ticks: 0 };
const F = { grade: "petrol" as FuGrade, price: "", own: true, sure: 0, msg: "", how: "", done: "", no: "" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person at the head office signs in with their own PIN. 8642 is the sample duress PIN: the tablet
 *  looks the same but shows no stations, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "m1", name: "Eric", role: "manager", pin: "1357", duress: "8642" },
  { person: "c1", name: "Paul", role: "cashier", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "station-network", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engines, with five sample stations
const PEOPLE = STAFF.staff.map((p) => ({ id: p.person, role: p.role as "owner" | "manager" | "cashier" })), PATH = "/station/network", ONE_DAY = 86_400, FUELS = ["petrol", "diesel"] as const;
let SHIFT = 0;                                                     // the sample's sales were earlier
const now = (): number => Math.floor(Date.now() / 1000) + SHIFT;
const me = (): string => GATE.me()?.person ?? "";
const decimals = (): number => { try { return new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
const num = (n: number, places: number): string => new Intl.NumberFormat(C.locale(), { minimumFractionDigits: places === 3 ? 2 : 0, maximumFractionDigits: places }).format(n / 10 ** places);
/** A price may have more decimals than money: 1.849. */
const price = (n: number): string => { const d = decimals(); try { return new Intl.NumberFormat(C.locale(), { style: "currency", currency: C.pack().currency, minimumFractionDigits: d, maximumFractionDigits: d + 3 }).format(n / 1000 / 10 ** d); } catch { return String(n / 1000 / 10 ** d); } };
const money = (n: number): string => C.money(n), V: FvCtx = { t, icon, money, price, num };
/** Sample prices in the money of the country chosen, not a real station's. */
const unitMinor = (): number => (decimals() === 0 ? 1000 : 100 * 10 ** (decimals() - 2));
const SITES = [["Horizon", "company"], ["Hill Road", "company"], ["Lakeside", "consignment"], ["Harbour", "dealer"], ["Airport", "company"]] as const;
let ORD = null as unknown as FuOrders, NET = null as unknown as FuNetwork, BR: FuBranch[] = [], HO = null as unknown as FuHeadOffice, SENT: { id: string; to: string[] } | null = null, FROM = 0;
function clear(): void { Object.assign(F, { price: "", msg: "", how: "", sure: 0 }); }
function seed(): void {
  const u = unitMinor(), L = 1000; NET = new FuNetwork(); BR = []; SENT = null; clear(); F.done = ""; F.own = true; F.grade = "petrol"; SHIFT = -2 * 3600; FROM = now() - ONE_DAY;
  SITES.forEach(([name, kind], n) => {
    const setup: FuSetup = { id: name, unit: "litre", currency: C.pack().currency, cash_step: 1, digits: 9, offset: 0, regulated: false, no_discount: false, pumps: [{ id: "P1", mode: "attendant", nozzles: FUELS.map((grade, i) => ({ id: `P1-${i + 1}`, grade, tank: `T${i + 1}`, meter: 0 })) }], prices: { petrol: (1849 + (kind === "dealer" ? 20 : 0)) * u, diesel: (1729 + (kind === "dealer" ? 10 : 0)) * u }, people: PEOPLE };
    const s = new LiveStation(setup, `k${n}`, now), k = new FuTanks(s, FUELS.map((grade, i) => ({ id: `T${i + 1}`, grade, size: 30_000 * L, level: (n === 1 ? 6_300 : 21_000 - i * 3_000) * L, factor: null, base: false, owner: kind === "consignment" ? "consignment" : "own" }))); NET.add(s); let no = 0;
    FUELS.forEach((_, i) => { for (const q of [310 + n * 40, 275 + n * 25]) { const z = `P1-${i + 1}`, m = s.meters[z]!; no += 1; s.authorise("P1", "c1"); s.up("P1", z, m, no); s.down("P1", m + q * L, no); for (const f of s.unpaid()) s.pay(f.id, "cash", s.due(f), "c1"); } });
    if (n !== 4) for (const x of k.tanks) k.closeDay(x.id, { qty: k.book(x.id) - 3 * L, water: 0, tenths: 150 }, "m1");
    BR.push({ station: s, tanks: k, kind, dealer: kind === "dealer" ? "d1" : null, commission: 50 * u, cost: { petrol: 1500 * u, diesel: 1420 * u }, tax_bp: 1800 });
  });
  SHIFT = 0; ORD = new FuOrders(BR[0]!.station, { fuel: { diesel: { least: 100 * L, most: 2000 * L }, petrol: { least: 50 * L, most: 200 * L } }, gas: [{ id: "12", price: 17 * u, deposit: 40 * u }], fee: 15 * u, free_from: 1000 * u }); const day0 = Math.floor(now() / ONE_DAY);
  ([["w1", { kind: "fuel", grade: "diesel", qty: 600 * L, day: day0 + 1 }], ["w2", { kind: "gas", gas: "12", count: 3, empties: 3, day: day0 + 1 }], ["w3", { kind: "fuel", grade: "diesel", qty: 1500 * L, day: day0 + 2 }], ["w4", { kind: "fuel", grade: "petrol", qty: 80 * L, day: day0 + 2 }]] as const).forEach(([id, w], n) => ORD.place(id, `h${n}`, `p${n}`, w, `40${n}81${n}`)); ORD.answer("w1", true, "m1"); F.no = "";
  HO = new FuHeadOffice(BR, ["o1", "m1"]); NET.offline.add("Lakeside");
}

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [{ id: "stations", kind: "action", title: t("fu_n_title"), act: "view:stations" }, ...(GATE.limited ? [] : [{ id: "prices", kind: "action", title: t("fu_prices"), act: "view:prices" } as Entry, { id: "orders", kind: "action", title: t("fu_y_tab_order"), act: "view:orders" } as Entry, { id: "month", kind: "action", title: t("fu_n_month"), act: "view:month" } as Entry])],
  account: () => sampleAccount(t, GATE.role() || "cashier", ["cashier", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const tabs = (): string => `<nav class="ntabs" aria-label="${esc(t("title"))}">${([["stations", "fu_n_title"], ["prices", "fu_prices"], ["orders", "fu_y_tab_order"], ["month", "fu_n_month"]] as const).map(([k, w]) => `<button class="secondary" data-act="view:${k}"${S.view === k ? ' aria-current="page"' : ""}>${esc(t(w))}</button>`).join("")}</nav>`;
const says = (): string => `${F.done ? noticeHtml(t, { level: "success", text: F.done }) : ""}${F.msg ? noticeHtml(t, { level: "error", text: F.msg, how: F.how || t("fd_type_again") }) : ""}`;
const kindWord = (b: FuBranch): string => t(b.kind === "dealer" ? "fu_n_dealer" : b.kind === "consignment" ? "fu_n_consign" : "fu_n_company"), waits = (b: FuBranch): boolean => !!SENT && SENT.to.includes(b.station.s.id) && NET.without(SENT.id).includes(b.station.s.id);
function stationsView(): string {
  const line = (b: FuBranch): string => { const id = b.station.s.id, low = b.tanks.tanks.filter((x) => b.tanks.low(x.id)).length, sold = b.station.fills.reduce((a, f) => a + f.qty, 0); return `<tr><th scope="row">${esc(id)}<br><span class="sub">${esc(kindWord(b))}</span>${NET.offline.has(id) ? `<br>${fvState(V, { word: "fu_n_offline", icon: "ui-offline", tone: "ask" })}` : ""}</th>${FUELS.map((g) => `<td><bdi>${esc(price(b.station.live[g]!))}</bdi></td>`).join("")}<td>${esc(fvQty(V, sold, "litre"))}${low ? `<br>${fvState(V, { word: "fu_low", icon: "ui-bell", tone: "ask" })}` : ""}</td></tr>${waits(b) ? `<tr><td colspan="4">${icon("ui-clock")} ${esc(t("fu_n_waits"))}</td></tr>` : ""}`; };
  return `<h2>${esc(t("fu_n_title"))}</h2><section class="card"><table class="ntable"><thead><tr><th scope="col">${esc(t("fu_y_tab_here"))}</th>${FUELS.map((g) => `<th scope="col">${esc(t(FV_GRADE[g]!))}</th>`).join("")}<th scope="col">${esc(t("fu_d_sold"))}</th></tr></thead><tbody>${BR.map(line).join("")}</tbody></table><p class="sub">${esc(fvPer({ ...V, price: () => "1" }, 1, "litre").replace("1", "").trim())}</p></section>`;
}
function pricesView(): string {
  const boss = GATE.role() !== "cashier", now_ = BR[0]!.station.live[F.grade]!, press = (act_: string, name: string, on: boolean): string => `<button class="secondary" data-act="${act_}" aria-pressed="${on}">${esc(name)}</button>`;
  if (!boss) return `<h2>${esc(t("fu_prices"))}</h2><p>${esc(t("fd_ask_manager"))}</p>`;
  return `<h2>${esc(t("fu_prices"))}</h2><section class="card">${says()}<p>${esc(t("fu_which_fuel"))}</p><div class="acts" role="group" aria-label="${esc(t("fu_which_fuel"))}">${FUELS.map((g) => press(`grade:${g}`, `${t(FV_GRADE[g]!)} · ${fvPer(V, BR[0]!.station.live[g]!, "litre")}`, F.grade === g)).join("")}</div><p>${esc(t("fu_n_who"))}</p><div class="acts" role="group" aria-label="${esc(t("fu_n_who"))}">${press("own:1", t("fu_n_own"), F.own)}${press("own:0", t("fu_n_title"), !F.own)}</div>
    <label class="field" for="nPrice"><span>${esc(t("fu_new_price", { fuel: t(FV_GRADE[F.grade]!) }))}</span><input id="nPrice" data-field="price" value="${esc(F.price)}" placeholder="${esc(fuTyped(now_, decimals() + 3, C.locale()).replace(/0{1,2}$/, ""))}" inputmode="decimal" autocomplete="off"></label><div class="acts"><button class="primary" data-act="send">${esc(t("fu_n_send"))}</button></div><p class="sub">${esc(t("fu_price_rule"))}</p></section>`;
}
function monthView(): string {
  const m = HO.closed.get("now"), rows: [string, string][] = m ? [["fu_n_fuel", fvQty(V, m.sold, "litre")], ["fu_n_gross", money(m.gross)], ["fu_n_net", money(m.net)], ["fu_n_commission", money(m.commission)], ["fu_n_stock", money(m.stock)], ["fu_n_missing", money(m.rows.reduce((a, r) => a + r.lost, 0))]] : [];
  return `<h2>${esc(t("fu_n_month"))}</h2>${says()}${m ? `<section class="card"><dl class="fk-sum">${rows.map(([w, x]) => `<div><dt>${esc(t(w))}</dt><dd><bdi>${esc(x)}</bdi></dd></div>`).join("")}</dl></section><section class="card"><table class="ntable"><thead><tr><th scope="col">${esc(t("fu_y_tab_here"))}</th><th scope="col">${esc(t("fu_n_fuel"))}</th><th scope="col">${esc(t("fu_n_net"))}</th></tr></thead><tbody>${m.rows.map((r) => `<tr><th scope="row">${esc(r.station)}</th><td>${esc(fvQty(V, r.sold, "litre"))}</td><td><bdi>${esc(money(r.net))}</bdi></td></tr>`).join("")}</tbody></table></section>` : GATE.role() === "cashier" ? `<p>${esc(t("fd_ask_manager"))}</p>` : `<div class="acts"><button class="primary" data-act="close">${esc(t("fu_n_close"))}</button></div>`}`;
}
/** Fuel and gas that customers want brought to them: a yes or a no, day by day, with what each day holds. A no always says why. */
const NO_WHY = ["fu_y_why_no", "fu_w_amount"] as const;
function ordersView(): string {
  const boss = GATE.role() !== "cashier", days = [...new Set(ORD.list.map((o) => o.day))].sort((a, b) => a - b), day = (d: number): string => new Intl.DateTimeFormat(C.locale(), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(d * ONE_DAY * 1000), what = (o: FuOrder): string => (o.kind === "fuel" ? `${t(FV_GRADE[o.grade!]!)}, ${fvQty(V, o.qty, "litre")}` : `${t("fu_cyl", { kg: o.gas ?? "" })} × ${num(o.count, 0)}`);
  const asks = (o: FuOrder): string => (o.state !== "placed" || !boss ? "" : F.no === o.id ? `<p>${esc(t("fu_r_why"))}</p><div class="acts" role="group" aria-label="${esc(t("fu_r_why"))}">${NO_WHY.map((w, i) => `<button class="secondary" data-act="why:${i}">${esc(t(w))}</button>`).join("")}</div><button class="link" data-act="no:">${icon("ui-arrow-left")}${esc(t("back"))}</button>` : `<div class="acts"><button class="primary" data-act="yes:${o.id}">${esc(t("fu_r_accept"))}</button><button class="secondary" data-act="no:${o.id}">${esc(t("fu_r_refuse"))}</button></div>`);
  const load = (d: number): string => { const on = ORD.list.filter((o) => o.day === d && !["refused", "cancelled"].includes(o.state)), cyl = on.reduce((a, o) => a + o.count, 0); return [...FUELS.map((g) => { const q = on.filter((o) => o.grade === g).reduce((a, o) => a + o.qty, 0); return q ? `${t(FV_GRADE[g]!)}, ${fvQty(V, q, "litre")}` : ""; }), cyl ? t("fu_v_cylinders", { n: num(cyl, 0) }) : ""].filter(Boolean).join(" · "); };
  return `<h2>${esc(t("fu_y_tab_order"))}</h2>${says()}${days.length ? days.map((d) => `<h3>${esc(day(d))}</h3>${load(d) ? `<p class="sub">${esc(t("fu_r_day", { list: load(d) }))}</p>` : ""}${ORD.list.filter((o) => o.day === d).map((o) => `<section class="card"><div class="row"><div><strong>${esc(what(o))}</strong><span class="sub">${esc(t("fu_v_order", { n: num(ORD.list.indexOf(o) + 1, 0) }))} · <bdi>${esc(money((o.kind === "fuel" ? fuAmount(o.qty, o.price) : o.price * o.count) + o.deposit + o.fee))}</bdi></span></div>${fvState(V, FV_ORDER[o.state]!)}</div>${o.why ? `<p class="sub">${esc(t(o.why))}</p>` : ""}${asks(o)}</section>`).join("")}`).join("") : `<p>${esc(t("fu_v_none"))}</p>`}`;
}
function toStations(): void { clear(); S.view = "stations"; }

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "station.network", "Station network", { short_side: 768, touch: true, speaker: true, camera: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** The head office page is a tablet with a touch screen, or with keys and no touch (catalog/devices.v1.json: the tablet); the panel chooses. */
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the stations, the prices and the month; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH, step: S.view === "stations" ? undefined : S.view } : null),
    state: S, keys: ["view"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function back(): void { if (TRAIL?.canBack()) { clear(); TRAIL.back(); } else { toStations(); draw(); } }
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
function body(): string { if (GATE.limited) { S.view = "stations"; return `<h2>${esc(t("fu_n_title"))}</h2>`; } return `${tabs()}${S.view === "prices" ? pricesView() : S.view === "orders" ? ordersView() : S.view === "month" ? monthView() : stationsView()}`; }
const tell = (r: FuRes): boolean => { if (r.ok) return true; F.msg = t(FV_WHY[r.why ?? ""] ?? "fu_w_reading"); F.how = t("fd_ask_manager"); return false; };
function act(a: string): void {
  if (GATE.act(a)) { if (!GATE.open) toStations(); return; }
  const [k = "", v = ""] = a.split(":"); if (k === "back") { back(); return; } if (GATE.limited) { draw(); return; } F.msg = ""; F.how = ""; F.done = "";
  if (k === "view") { clear(); S.view = v as View; } else if (k === "grade") { F.grade = v as FuGrade; F.price = ""; } else if (k === "own") F.own = v === "1";
  else if (k === "yes") tell(ORD.answer(v, true, me())); else if (k === "no") F.no = v; else if (k === "why") { if (tell(ORD.answer(F.no, false, me(), NO_WHY[Number(v)]))) F.no = ""; }
  else if (k === "send") send(); else if (k === "close") { const r = HO.close("now", FROM, now(), me()); if (r.open) { F.msg = t("fu_n_not_yet", { names: r.open.join(", ") }); F.how = t("fu_n_not_how"); } else if (tell(r)) F.done = t("fu_n_closed"); }
  draw();
}
/** Dealers set their own prices: a price for our own stations never reaches them. */
function send(): void {
  const live = BR[0]!.station.live[F.grade]!, n = fuReadPrice(F.price, decimals() + 3, C.locale(), live); if (!n) { F.msg = t("fu_w_price"); F.how = t("fd_type_again"); return; } if (fuFarPrice(n, live) && F.sure !== n) { F.sure = n; F.msg = t("fu_far_price", { price: fvPer(V, live, "litre") }); F.how = t("fu_far_how"); return; }
  const to = BR.filter((b) => !F.own || b.kind !== "dealer").map((b) => b.station.s.id), id = `net-${now()}-${F.grade}`; NET.price(id, F.grade, n, now(), me(), to); SENT = { id, to }; F.price = ""; const late = NET.without(id).filter((x) => to.includes(x)).length;
  F.done = [t("fu_n_sent", { n: num(to.length - late, 0) }), late ? t("fu_n_later", { n: num(late, 0) }) : ""].filter(Boolean).join(". ");
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "stations", "prices", "wrong_price", "far_price", "price_sent", "price_waits", "back_online", "orders", "order_accepted", "order_refuse", "order_refused", "month", "tank_not_checked", "month_closed"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); toStations(); draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); toStations(); if (["prices", "wrong_price", "far_price", "price_sent", "price_waits", "back_online"].includes(k)) act("view:prices"); if (k === "wrong_price") act("send"); if (k === "far_price") { F.price = fuTyped(189 * unitMinor(), decimals() + 3, C.locale()); act("send"); } if (["price_sent", "price_waits", "back_online"].includes(k)) { F.price = fuTyped(1899 * unitMinor(), decimals() + 3, C.locale()); act("send"); } if (k === "price_waits" || k === "back_online") { if (k === "back_online") NET.back("Lakeside"); act("view:stations"); }
      if (k.startsWith("order")) act("view:orders"); if (k === "order_accepted") act("yes:w3"); if (k === "order_refuse" || k === "order_refused") act("no:w4"); if (k === "order_refused") act("why:0");
      if (["month", "tank_not_checked", "month_closed"].includes(k)) act("view:month"); if (k === "month_closed") { const b = BR[4]!; for (const x of b.tanks.tanks) b.tanks.closeDay(x.id, { qty: b.tanks.book(x.id), water: 0, tenths: 150 }, "m1"); } if (k === "tank_not_checked" || k === "month_closed") act("close");
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; if (el.dataset["field"] === "price") F.price = plain(el.value).slice(0, 24); });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    const was = S.country; if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (S.country !== was) { seed(); toStations(); } if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (GATE.tick()) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
