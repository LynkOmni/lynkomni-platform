/** LynkGate control room (build section 9; GATE UPDATE, master blueprint section 90, emulator gate.control_room; LIVE ALERTS). Every lane
 *  of the site on one screen: what needs somebody now, who is called and who is on the way; opening a gate from here with a reason;
 *  closing a lane; turning a lane round with a second person; the free spaces, the charging bays and a parked car; and charges a driver
 *  says are wrong. The emergency opening needs no PIN. The real engines are ts/src/gatelive.ts LiveGate, ts/src/gatewatchlive.ts
 *  LiveGateWatch and ts/src/gatespotslive.ts LiveGateSpots. A signal never closes an alert, and the barrier's own safety sensor always
 *  wins. Sample data only. */
import { LivePower, pwWarn, pwWords } from "../../../ts/src/power.js";
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { AlertBell, alertListHtml, alertNoteHtml, alertRead, alertRing, type AlertCard } from "../../../ts/src/alertcard.js";
import { alertOrder, type AlertDo } from "../../../ts/src/alerts.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { feelFor } from "../../../ts/src/notify.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, plain, stateButtons, randomBelow } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { designedState, panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { gaAnswer } from "../../../ts/src/gateassist.js";
import { gnSigns } from "../../../ts/src/gateanswer.js";
import { LiveGate } from "../../../ts/src/gatelive.js";
import type { GtLane, GtRes } from "../../../ts/src/gatelive.js";
import { LiveGateSpots } from "../../../ts/src/gatespotslive.js";
import { LiveGateDesk } from "../../../ts/src/gatedesklive.js";
import { LiveGatePlace } from "../../../ts/src/gateplacelive.js";
import { LiveGateSetup } from "../../../ts/src/gatesetlive.js";
import { gateRoads } from "../../../ts/src/gateroads.js";
import { gateTolls } from "../../../ts/src/gatetoll.js";
import { LiveGateShops } from "../../../ts/src/gateshoplive.js";
import { gateShopSet } from "../../../ts/src/gateshop.js";
import { LiveFreeFlow } from "../../../ts/src/gateflowlive.js";
import { gateReports } from "../../../ts/src/gatereport.js";
import { LiveGateReports } from "../../../ts/src/gatereportlive.js";
import { LiveGateAsks } from "../../../ts/src/gatehomelive.js";
import { gateSettings, type GsHost } from "../../../ts/src/gateset.js";
import { LiveGateWatch, gwWord, type GwAlert } from "../../../ts/src/gatewatchlive.js";
import { plainDigits } from "../../../ts/src/freetools.js";
import { gvSign } from "../../../ts/src/gateview.js";
import { insFindHtml, insSample } from "../../../ts/src/installers.js";
import { SignDesk, SN_PLATE, snGateLines, snHost, type SnSign } from "../../../ts/src/sitesign.js";
import { formatMoney } from "../../../ts/src/pos.js";

declare const DATA: Build & { brand: { body: string } };
const ROOM_TABS = ["now", "spaces", "wrong", "day", "roads", "reports", "setup"] as const, TAB_WORD = { now: "ga_r_now", spaces: "ga_r_spaces", wrong: "ga_d_wrong", day: "ga_p_today", roads: "ga_y_t", reports: "ga_x_t", setup: "ga_st_t" } as const;
type View = (typeof ROOM_TABS)[number] | "lane";
const S: PanelState & { view: View; lane: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "now", lane: "", ticks: 0 };
/** What the person typed. "ask" is what is being done at a lane (open, shut) or the charge being decided. */
const F = { reason: "", note: "", ticket: "", plate: "", ask: "", msg: "", how: "", at: "", done: "", found: "", urgent: false };
/** The box open on an alert's card: what was done, or who it goes to. */
let OPEN: { id: string; what: "done" | "pass"; text: string; missing: boolean } | null = null;
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so every opening, closing and answer is theirs. 8642
 *  is the sample duress PIN: the screen looks the same but shows no lanes, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "m1", name: "Eric", role: "manager", pin: "2580", duress: "8642" },
  { person: "g1", name: "Paul", role: "guard", pin: "1357" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "gate-control", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engines, with a sample car park
const NAME: Record<string, string> = { g1: "Paul", m1: "Eric", o1: "Grace" };
const PEOPLE = STAFF.staff.map((p) => ({ id: p.person, role: p.role })), H = 3600;
let SHIFT = 0;                                                     // the sample's stays and calls began earlier
const now = (): number => Math.floor(Date.now() / 1000) + SHIFT;
const me = (): string => GATE.me()?.person ?? "";
let SET: LiveGateSetup, HOME: LiveGatePlace, SHOP: LiveGateDesk, REP: LiveGateReports, TELL: LiveGateAsks;
const LINE = (): string[] => SET.told;                             // who is called, in the order the owner set
let P = new LiveGate(PEOPLE, "sample", now); const setUp = (): void => { SET = new LiveGateSetup(P); HOME = new LiveGatePlace(P); SHOP = new LiveGateDesk(P, HOME); REP = new LiveGateReports(P, (ref) => SHOP.sales.find((s) => s.id === ref)?.site ?? null); TELL = new LiveGateAsks(P); SET.told = ["g1", "m1", "o1"]; }; setUp();
let A = new LiveGateWatch(P, LINE), B = new LiveGateSpots(P), SITE = "", IN = "", OUT = "", BOTH = "", TICKET = "", POWER = new LivePower(now);
/** The sample barriers answer a moment later; `busy`: the sample lane still has something in it. */
let SOON: { lane: string; at: number; what: "opened" | "closed" }[] = [], busy = false;
const PATH = "/gate/control", num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n);
const money = (n: number): string => C.money(n), clock = (s: number): string => C.clock(s * 1000);
function clear(): void { for (const k of ["reason", "note", "ticket", "plate", "ask", "msg", "how", "at", "found"] as const) F[k] = ""; OPEN = null; }
/** The sample days before today: made-up cars that came, paid and left. */
function past(): void {
  for (let d = 9; d >= 1; d--) {
    const day = REP.dayStart(Math.floor(Date.now() / 1000)) - d * 24 * H, at = (h: number): void => { SHIFT = Math.round(day + h * H - Date.now() / 1000); }, E: [number, "in" | "out", string][] = [];
    for (let i = 0; i < 4 + (d * 5) % 4; i++) { const a = 7 + i * 1.6 + (d % 3) * 0.4, plate = `LK ${100 + d * 20 + i} ${"ABC"[i % 3]}`; E.push([a, "in", plate], [a + 0.3 + ((i * 7 + d) % 5) * 1.1, "out", plate]); }
    at(6.5); const drawer = P.openDrawer(SITE, "g1", 0).id!; let sum = 0;
    for (const [h, dir, plate] of E.sort((x, y) => x[0] - y[0])) { at(h); const l = dir === "in" ? IN : OUT; P.arrive(l, { plate }); const due = P.waitingAt(l); if (due) { P.payHere(l, "cash", "g1", due); sum += due; } const r = P.open(l, "g1", "", null); if (r.id) P.through(r.id, 1); }
    at(23); P.closeDrawer(drawer, sum, "g1");
  }
  SHIFT = 0;
}
let KS: LiveGateShops;
function seed(): void {
  P = new LiveGate(PEOPLE, "sample", now); setUp(); A = new LiveGateWatch(P, LINE); B = new LiveGateSpots(P); SOON = []; busy = false; clear(); F.done = ""; F.urgent = false; SHIFT = 0; GS.reset(); GX.clear(); GX.reset(); GT.reset(); GZ.reset(); GR.clear(); road();
  SITE = P.addSite({ name: "City Car Park", kind: "parking", currency: C.pack().currency, spaces: 30, exit_s: 900, parking: { free_s: 900, steps: [{ up_to_s: H, price: 200 }, { up_to_s: 3 * H, price: 500 }], block_s: H, block: 100, day_max: 1500 } }, "m1").id!;
  SHOP.addItem({ site: SITE, kind: "pass", name: t("ga_d_month"), days: 30, entries: null, price: 3000 }, "m1"); SHOP.addItem({ site: SITE, kind: "valet", name: t("ga_d_vp"), days: 0, entries: null, price: 800 }, "m1"); HOME.addArea({ site: SITE, name: t("ga_st_area_eg"), permits: 12, days: 90, price: 6000 }, "m1"); HOME.addTenant({ site: SITE, name: "Kwame Tailors", people: ["kwame.tailors"], vehicles: 6, visitors_day: 10 }, "m1"); HOME.tenantVehicle("Van", "LK 777 T", "kwame.tailors");
  KS = new LiveGateShops(P); SHOP.also = (x, a, b) => KS.income(x, a, b); for (const [n, p] of [[10, 1500], [50, 6000]] as const) KS.addPack({ site: SITE, hours: n, price: p }, "m1"); KS.addShop({ site: SITE, name: "Esi Books", people: ["esi.books"] }, "m1"); KS.answered(KS.buy(KS.packs[1]!.id, "mobile_money", "esi.books").id!, true);
  const lane = (name: string, dir: "in" | "out", turns = false): string => P.addLane({ site: SITE, name, dir, turns, types: ["plate", "qr", "manual"] }, "m1").id!;
  IN = lane("1", "in"); OUT = lane("2", "out"); BOTH = lane("3", "in", true);
  P.addAccount({ name: "Staff", kind: "allowed", site: SITE, plates: ["LK 900 Z"] }, "m1");
  past();
  const goIn = (plate: string, h: number): string => { SHIFT = -h * H; P.arrive(IN, { plate }); const r = P.open(IN, "g1"); P.through(r.id!, 1); return r.ticket ?? ""; };
  TICKET = goIn("LK 204 A", 5.5); const ev = goIn("LK 317 B", 4); goIn("LK 588 C", 3);
  SHIFT = -2 * H; P.arrive(OUT, { plate: "LK 588 C" }); P.openDrawer(SITE, "g1", 5000); P.payHere(OUT, "cash", "g1", 500); const out = P.open(OUT, "g1"); if (out.id) { P.through(out.id, 1); P.dispute(out.id, "driver", t("ga_p_wrong_hint")); }
  B.addRow({ site: SITE, level: "1", row: "A", first: 1, count: 8, kind: "any", walk_m: 20 }, "m1"); B.addRow({ site: SITE, level: "2", row: "C", first: 1, count: 8, kind: "any", walk_m: 60 }, "m1"); B.addRow({ site: SITE, level: "1", row: "E", first: 1, count: 3, kind: "charging", walk_m: 15 }, "m1");
  POWER = new LivePower(now); cut(100, 90, 0, "mains");
  P.setNotice(SITE, { who: "City Car Park", why: t("sn_why_gate_eg"), contact: t("sn_reach_eg") }, "m1"); SIGNS.reset();
  B.bayRule(SITE, { back_s: 900, block_s: 1800, price: 200, most: 2000, gift_s: 0 }, "m1");
  const spot = (row: string, no: number): string => B.spots.find((s) => s.row === row && s.no === no)!.id;
  SHIFT = -4 * H; B.charger(spot("E", 1), "began", ev); SHIFT = -H; B.charger(spot("E", 1), "done"); SHIFT = -0.5 * H; B.charger(spot("E", 2), "began");
  SHIFT = 0; refresh();
  SHIFT = -150; for (const l of [IN, OUT, BOTH]) A.says(l, "ok"); A.help(OUT); SHIFT = -60; P.arrive(IN, { plate: "LK 900 Z" }); const s = P.open(IN); if (s.id) { P.through(s.id, 2); } A.look(); SHIFT = 0; for (const l of [IN, OUT, BOTH]) A.says(l, "ok");
}
/** What an owner or a manager sets; every rule is in ts/src/gatesetlive.ts. */
const weekday = (d: number): string => new Intl.DateTimeFormat(C.locale(), { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 5 + d)));
const longOf = (m: number): string => { const [n, unit] = m < 60 ? [m, "minute"] : m < 1_440 || m % 1_440 ? [m / 60, "hour"] : [m / 1_440, "day"]; return new Intl.NumberFormat(C.locale(), { style: "unit", unit: unit as string, unitDisplay: "long" }).format(n as number); };
const GSH: Omit<GsHost, "T"> = { t: (k, v) => t(k, v), esc, num: (n) => num(n), money: (n) => money(n), unit: () => 10 ** (new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2), when: (x) => `${C.date(x * 1000)} · ${clock(x)}`, hours: (m) => new Intl.DateTimeFormat(C.locale(), { timeStyle: "short", timeZone: "UTC" }).format(new Date(m * 60_000)), day: weekday, long: longOf, now: () => now(), me: () => me(), name: (id) => NAME[id] ?? "", lane: (id) => laneName(id), staff: () => STAFF.staff.map((p) => ({ id: p.person, name: p.name })), redraw: () => draw(), random: (n) => randomBelow(n), owner: () => GATE.role() === "owner", siteName: () => P.site(SITE)?.name ?? "", dir: () => ({ lang: S.lang, dir: DATA.i18n[S.lang]?.dir ?? "ltr" }), G: () => P, S: () => SET, H: () => HOME, K: () => SHOP, B: () => B, site: () => SITE };
const GZ = gateShopSet({ ...GSH, K2: () => KS });
const GT = gateTolls({ ...GSH, currency: () => C.pack().currency, pickSite: (id) => { SITE = id; GS.clear(); GX.clear(); } }), GS = gateSettings({ ...GSH, T: () => ({ price: () => GT.price(), sites: () => GT.sites(), shops: () => GZ.html() }) });
/** A made-up road of three points with its own customers, another company's customer and two plates the camera could not read. */
let ROAD: LiveFreeFlow; const BLUR: Record<string, string> = {};
function road(): void {
  ROAD = new LiveFreeFlow([{ id: "a", at_m: 0 }, { id: "b", at_m: 12_000 }, { id: "c", at_m: 20_000 }], { classes: { car: 0, van: 0, truck_3: 0 }, per_km: { car: 25, van: 35, truck_3: 90 } }, { single_m: 6_000, pay_days: 21, remind_days: 10, late_fee: 100 }, "sample", PEOPLE, now);
  ROAD.addAccount({ plates: ["LK 204 A"] }); ROAD.addAccount({ plates: ["LK 317 B"] }); ROAD.addAccount({ plates: ["NL 77 X"], home: "Nile Tolls" }); ROAD.addAccount({ plates: ["NL 81 Y"], home: "Nile Tolls" }); let n = 0;
  const go = (plate: string, h: number, pts: string, cls = "car"): void => { [...pts].forEach((p) => { ROAD.read({ id: `s${++n}`, point: p, t: Math.floor(Date.now() / 1000 - h * H + "abc".indexOf(p) * 420), plate, sure: 99, cls }); }); };
  go("LK 204 A", 30, "abc"); go("LK 317 B", 26, "ac", "van"); go("NL 77 X", 24, "ab"); go("NL 81 Y", 20, "abc", "truck_3"); go("LK 900 Z", 9, "b"); go("LK 552 D", 7, "abc"); go("LK 204 A", 5, "bc");
  for (const [id, h, p, x] of [["u1", 3, "a", "LK 3?7 B"], ["u2", 2.5, "c", "?? 5?2 ?"]] as const) { ROAD.read({ id, point: p, t: Math.floor(Date.now() / 1000 - h * H), plate: x.replace(/\?/g, "8"), sure: 40, picture: id }); BLUR[id] = x; }
}
const POINTS = (id: string): string => ({ a: "Hill Road", b: "River Bridge", c: "Airport" })[id] ?? id, CLASSES: Record<string, string> = { bicycle: "ga_y_bicycle", motorbike: "ga_c_motorbike", car: "ga_c_car", van: "ga_c_van", bus: "ga_c_bus" };
const GR = gateRoads({ t: (k, v) => t(k, v), esc, num: (n, d = 0) => new Intl.NumberFormat(C.locale(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(n), money: (n) => money(n), decimals: () => new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2, when: (x) => `${C.date(x * 1000)}, ${clock(x)}`, date: (x) => C.date(x * 1000), now: () => now(), offset: () => 0, me: () => me(), manager: () => boss(), dir: () => ({ lang: S.lang, dir: DATA.i18n[S.lang]?.dir ?? "ltr" }), redraw: () => draw(), F: () => ROAD, roadName: () => "Hill Road – Airport", point: POINTS, cls: (c) => (CLASSES[c] ? t(CLASSES[c]!) : t("ga_y_truck", { n: num(Number(c.slice(6))) })), who: (id) => { const i = ROAD.accounts.findIndex((x) => x.id === id); return i === 0 ? "Ama Mensah" : i === 1 ? "Kivu Foods" : null; }, seen: (r) => BLUR[r.id] ?? "" });
const GX = gateReports({ t: (k, v) => t(k, v), esc, num: (n, d = 0) => new Intl.NumberFormat(C.locale(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(n), money: (n) => money(n), decimals: () => new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2, clock, date: (x) => C.date(x * 1000), hours: (m) => new Intl.DateTimeFormat(C.locale(), { timeStyle: "short", timeZone: "UTC" }).format(new Date(m * 60_000)), long: longOf, now: () => now(), me: () => me(), lane: (id) => laneName(id), staff: () => STAFF.staff.map((p) => ({ id: p.person, name: p.name })), dir: () => ({ lang: S.lang, dir: DATA.i18n[S.lang]?.dir ?? "ltr" }), online: () => S.online, redraw: () => draw(), site: () => SITE, siteName: () => P.site(SITE)?.name ?? "", G: () => P, R: () => REP, A: () => TELL });
/** The made-up backup power of the site. */
function cut(percent: number, minutes: number, ago = 0, source: "battery" | "mains" = "battery"): void { POWER.says(SITE, { t: now() + ago, source, percent, minutes, low: false, worn: false }); }
/** The sample spaces' sensors speak every few minutes, as real ones do. */
function refresh(): void { for (const s of B.spots) if (s.kind === "any") B.seen(s.id, (s.row === "A" && s.no <= 5) || (s.row === "C" && s.no === 3), now(), s.row === "C" && s.no === 3 ? "LK 204 A" : undefined); const b = B.spots.find((s) => s.row === "E" && s.no === 3)!; B.seen(b.id, false, now()); }
const laneName = (id: string): string => { const l = P.lane(id); return l ? t(l.dir === "in" ? "ga_lane_in" : "ga_lane_out", { n: l.name }) : ""; };
const boss = (): boolean => GATE.role() === "manager" || GATE.role() === "owner";

const FITTERS = insSample(new Date().toISOString().slice(0, 10));   // who can fit gates near the sample car park
// ---- the signs an owner prints for the gate (ts/src/sitesign.ts); each says only what this gate does
const SIGNS = new SignDesk(snHost({ t: (k, v) => t(k, v), esc, icon: (id) => icon(id), num, lang: () => S.lang, packs: DATA.i18n, zone: () => ({ country: C.pack().sample ? "" : C.pack().code, currency: C.pack().currency }), local: () => [C.pack().locale.split("-")[0] ?? "", C.pack().ui], money: (m, c, l) => formatMoney(m, c, l) })), GATE_PAGE = "shop.lynkomni.com/city.car.park/cctv";
function signs(): SnSign[] {
  const s = P.site(SITE)!, reads = P.lanes.some((l) => l.site === SITE && l.types.includes("plate")), base = { page: reads ? GATE_PAGE : null, scan: "sn_scan_gate" }, why = P.notices[SITE]?.why ?? "";
  return [{ ...base, id: "rules", title: "sn_rules", picture: icon("product-gate"), lines: (x) => snGateLines(s, x) }, ...(reads ? [{ ...base, id: "plates", title: "sn_plates", picture: SN_PLATE, lines: (x: Parameters<SnSign["lines"]>[0]) => [x.t("sn_gate_reads"), ...(why ? [x.t("sn_for", { x: why })] : [])] }] : []), { ...base, id: "guarded", title: "sn_guarded", picture: icon("product-gate"), lines: () => [] }];
}

// ---- the live alerts
const why = (a: GwAlert): string => (a.kind === "look" ? gnSigns(a.signs, t) : t(a.kind === "forced" ? "ga_r_forced" : a.kind === "help" ? "ga_r_help" : a.kind === "quiet" ? "ga_r_quiet" : a.open ? "ga_r_not_close" : "ga_r_not_open"));
const card = (a: GwAlert): AlertCard => ({ id: a.id, word: gwWord(a.kind), text: `${laneName(a.lane)}: ${why(a)}`, st: A.state(a.id)!, minutes: Math.floor((now() - a.t) / 60), me: me(), name: (id) => NAME[id] ?? "", num, answer: true, manages: boss(), people: STAFF.staff.map((p) => ({ id: p.person, name: p.name })),
  open: OPEN?.id === a.id ? { what: OPEN.what, text: OPEN.text, missing: OPEN.missing } : null, when: clock, more: a.works === null ? [] : [t("ga_r_works", { time: clock(a.works) })], extra: S.view === "lane" ? [] : [{ label: t("ga_r_lane"), act: `lane:${a.lane}` }] });
const alertsHtml = (list: readonly GwAlert[]): string => alertListHtml(t, alertOrder(list.map((a) => ({ ...a, about: a.lane, word: gwWord(a.kind), opened: a.t }))).map((x) => card(A.alerts.find((a) => a.id === x.id)!)), num);
const BELL = new AlertBell();
function ring(): void { if (!GATE.open || GATE.limited) return; const s = BELL.due(A.open().map((a) => ({ id: a.id, word: gwWord(a.kind), st: A.state(a.id)! }))); if (s) alertRing(feelFor(s, { quiet: false, silent: false, lowData: false }).tones, EMULATOR_REGISTER.sounds.volume_gain[KIT.now().volume] ?? 0.06); }

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [...ROOM_TABS.map((v): Entry => ({ id: v, kind: "action", title: t(TAB_WORD[v]), act: `view:${v}` })), ...(GATE.limited ? [] : P.lanes.map((l): Entry => ({ id: l.id, kind: "action", title: laneName(l.id), act: `lane:${l.id}` })))],
  account: () => sampleAccount(t, GATE.role() || "guard", ["guard", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
const btn = (a: string, word: string, main = false, off = false): string => `<button class="${main ? "primary" : "secondary"}" data-act="${a}"${off ? " disabled" : ""}>${esc(t(word))}</button>`;
const field = (id: string, key: string, word: string, hint: string, value: string, mode = ""): string => `<label class="field" for="${id}"><span>${esc(t(word))}</span><input id="${id}" data-field="${key}" value="${esc(value)}" placeholder="${esc(hint)}" autocomplete="off"${mode ? ` inputmode="${mode}"` : ""}></label>`;
const error = (where: string, id: string): string => (F.msg && F.at === where ? noticeHtml(t, { level: "error", text: F.msg, field: id, how: F.how }) : "");
const facts = (...l: string[]): string => l.filter(Boolean).map((x) => `<bdi>${esc(x)}</bdi>`).join(" · ");
const tabsHtml = (): string => `${P.sites.length > 1 ? `<label class="field" for="gSite"><span>${esc(t("ga_st_site"))}</span><select id="gSite" data-pick="site" data-order="fixed" data-why="most_used">${P.sites.map((s) => `<option value="${s.id}"${s.id === SITE ? " selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>` : ""}<div class="tabs" role="tablist" data-order="fixed" data-why="most_used">${ROOM_TABS.map((v) => `<button type="button" role="tab" aria-selected="${S.view === v}" data-act="view:${v}">${esc(t(TAB_WORD[v]))}</button>`).join("")}</div>`;
/** The one opening that needs no PIN: it shows on the lock screen too, asks which lane, and writes down that it was used. */
function urgentHtml(): string {
  if (!F.urgent) return `<button class="secondary urgent" data-act="urgent:ask">${icon("ui-warning")}${esc(t("ga_urgent"))}</button>`;
  return `<div class="card" role="alertdialog" aria-labelledby="gUrg"><p id="gUrg"><strong>${esc(t("ga_urgent_which"))}</strong></p><div class="acts">${P.lanes.map((l) => `<button class="primary" data-act="urgent:${l.id}">${esc(laneName(l.id))}</button>`).join("")}<button class="primary" data-act="urgent:all">${esc(t("ga_r_all"))}</button><button class="secondary" data-act="urgent:no">${esc(t("cancel"))}</button></div></div>`;
}
const says = (l: GtLane): { word: string; icon: string; tone: string } => (l.turn ? { word: t("ppl_counter_closed"), icon: "ui-close", tone: "stop" } : gvSign(P.sign(l.id), { due: P.waitingAt(l.id), urgent: !!l.urgent, dir: l.dir }, t, money));
function nowView(): string {
  const list = A.open(), left = P.spacesLeft(SITE), warn = pwWarn(POWER.of(SITE), t, num);
  return `<h2>${esc(t("ga_r_now"))}</h2>${boss() ? GX.news() : ""}${warn ? noticeHtml(t, { level: "warning", ...warn }) : ""}${list.length ? alertsHtml(list) : `<p class="sub">${esc(t("ga_r_calm"))}</p>`}
    <section class="card" aria-labelledby="c_l"><h3 id="c_l">${esc(t("ga_lanes"))}${left === null ? "" : ` <span class="sub">${esc(t("ga_spaces", { n: num(left) }))}</span>`}</h3>${P.lanes.filter((l) => l.site === SITE).map((l) => { const s = says(l), n = list.filter((a) => a.lane === l.id).length;
      return `<div class="row"><div><strong>${esc(laneName(l.id))}</strong><span class="lane ${s.tone}">${icon(s.icon)}<span>${esc(s.word)}</span></span></div>${n ? `<span class="tag">${esc(t("ga_r_alerts", { n: num(n) }))}</span>` : ""}${btn(`lane:${l.id}`, "ga_r_lane")}</div>`; }).join("")}</section>${warn ? "" : `<section class="card" aria-labelledby="c_pw"><h3 id="c_pw">${esc(t("pw_t"))}</h3><p>${esc(pwWords(POWER.of(SITE), t, num))}</p></section>`}<div class="acts">${urgentHtml()}</div>`;
}
const STEPS = ["ga_r_t_closed", "ga_r_t_empty", "ga_r_t_second", "ga_r_t_lights", "ga_r_t_open"] as const;
function turnHtml(l: GtLane): string {
  if (!l.turn) return `<section class="card" aria-labelledby="c_t"><h3 id="c_t">${esc(t("ga_r_turn"))}</h3>${error("turn", "gTurn")}<p class="sub" id="gTurn">${esc(t("ga_r_turn_how"))}</p><div class="acts">${btn("turn", "ga_r_turn_go")}</div></section>`;
  const at = l.turn.step === "closed" ? 1 : l.turn.step === "empty" ? 2 : 3, mine = l.turn.by === me();
  return `<section class="card" aria-labelledby="c_t"><h3 id="c_t">${esc(t("ga_r_turn"))}</h3>${error("turn", "gTurn")}<ol class="steps" id="gTurn" data-order="fixed" data-why="steps">${STEPS.map((w, i) => `<li class="${i < at ? "did" : ""}"${i === at ? ' aria-current="step"' : ""}>${icon(i < at ? "ui-check" : i === at ? "ui-clock" : "ui-minus")}<span>${esc(t(w))}</span></li>`).join("")}</ol>
    ${at === 2 && mine ? `<p>${esc(t("ga_r_t_other"))}</p>` : ""}<div class="acts">${at === 1 ? btn("empty", "ga_r_t_look", true) : at === 2 ? (mine ? "" : btn("confirm", "ga_r_t_confirm", true)) : btn("lights", "ga_r_t_change", true)}${btn("stopturn", "ga_r_t_stop")}</div></section>`;
}
function laneView(): string {
  const l = P.lane(S.lane)!, s = says(l), list = A.open().filter((a) => a.lane === l.id), h = A.health(l.id), waits = P.waitingAt(l.id) || P.sign(l.id) === "wait";
  const head = `${backLink()}<h2>${esc(laneName(l.id))}</h2><p class="lane ${s.tone}">${icon(s.icon)}<span>${esc(s.word)}</span></p>${alertsHtml(list)}`;
  if (l.urgent) return `${head}${alertNoteHtml(t, { word: "urgent", text: t("ga_urgent_on", { time: clock(l.urgent.t) }) })}${boss() ? `<div class="acts">${btn("calm", "ga_urgent_end", true)}</div>` : `<p>${esc(t("fd_ask_manager"))}</p>`}`;
  const may = boss(), ask = !may ? `<p class="sub">${esc(t("fd_ask_manager"))}</p>` : "";
  const open = F.ask === "open" ? `${error("reason", "gReason")}${field("gReason", "reason", "ga_reason", t("ga_reason_hint"), F.reason)}<div class="acts">${btn("open", "ga_open", true)}${btn("ask:", "cancel")}</div>` : `<div class="acts">${btn("ask:open", "ga_r_far", !!waits, !S.online || !P.isOpen(l.id))}</div>${S.online ? "" : `<p class="sub">${esc(t("ga_r_far_net"))}</p>`}`;
  const shut = l.shut && now() < l.shut.until ? `<p>${facts(t("ga_r_until", { time: clock(l.shut.until) }), l.shut.note)}</p><div class="acts">${btn("again", "ga_s_again", true)}</div>`
    : F.ask === "shut" ? `${error("note", "gNote")}${field("gNote", "note", "ga_r_why_shut", t("ga_r_why_hint"), F.note)}<div class="acts">${btn("shut:1", "ga_r_hour", true)}${btn("shut:4", "ga_r_hours4")}${btn("ask:", "cancel")}</div>` : `<div class="acts">${btn("ask:shut", "ga_s_close", false, !!l.turn)}</div>`;
  if (l.turn) return `${head}${may ? turnHtml(l) : ask}<div class="acts">${urgentHtml()}</div>`;                    // while it is turned, nothing else can be done here
  return `${head}${may ? `<section class="card" aria-labelledby="c_o"><h3 id="c_o">${esc(t("ga_r_far"))}</h3><p class="sub">${esc(t("ga_r_far_how"))}</p>${open}</section><section class="card" aria-labelledby="c_s"><h3 id="c_s">${esc(t("ga_s_close"))}</h3>${shut}</section>${l.turns ? turnHtml(l) : ""}` : ask}
    <section class="card" aria-labelledby="c_h"><h3 id="c_h">${esc(t("ga_r_gate"))}</h3><p>${facts(t("ga_r_opens", { n: num(h.opens) }), t("ga_r_faults", { n: num(h.faults) }))}</p>${h.due ? `<p>${esc(t("ga_r_service"))}</p>${may ? `<div class="acts">${btn("serviced", "ga_r_serviced")}</div>` : ""}` : ""}</section><div class="acts">${urgentHtml()}</div>`;
}
function spacesView(): string {
  const bays = B.spots.filter((s) => s.site === SITE && s.kind === "charging");
  return `<h2>${esc(t("ga_r_spaces"))}</h2><div class="tiles">${B.levels(SITE).map((x) => `<div class="tile"><strong>${esc(num(x.free))}</strong><span>${esc(t("ga_r_level", { n: x.level }))}</span></div>`).join("")}</div>
    <section class="card" aria-labelledby="c_b"><h3 id="c_b">${esc(t("ga_r_bays"))}</h3>${bays.map((s) => { const c = B.charges.find((x) => x.spot === s.id && x.gone === null), pay = c ? B.staying(c.id) : null, st = B.state(s);
      return `<div class="row"><div><strong>${esc(t("ga_r_bay", { n: `${s.row}${s.no}` }))}</strong><span class="sub">${esc(c ? (c.done === null ? t("ga_r_charging", { time: clock(c.began) }) : t("ga_r_charged", { time: clock(c.done) })) : t(st === "free" ? "ga_r_free" : st === "taken" ? "ga_r_taken" : "ga_r_no_sign"))}</span>${pay?.price ? `<span>${esc(t("ga_r_over", { amount: money(pay.price) }))}</span>` : ""}</div></div>`; }).join("")}</section>
    <section class="card" aria-labelledby="c_f"><h3 id="c_f">${esc(t("ga_r_find"))}</h3>${error("ticket", "gTicket")}${field("gTicket", "ticket", "ga_r_ticket_no", TICKET.slice(2) || "4", F.ticket, "numeric")}<div class="acts">${btn("find", "ga_r_find", true)}</div>${F.found ? noticeHtml(t, { level: "success", text: F.found }) : ""}</section>`;
}
function wrongView(): string {
  const L = [...P.disputes].reverse();
  return `<h2>${esc(t("ga_d_wrong"))}</h2>${L.length ? "" : `<p class="sub">${esc(t("ga_r_no_wrong"))}</p>`}${L.map((d) => { const p = P.passed.find((x) => x.id === d.passed)!, f = gaAnswer(P, d.id), state = d.state === "open" ? "" : d.state === "upheld" ? t("ga_p_back", { amount: money(d.back) }) : t("ga_p_stays", { reason: d.reason });
    return `<section class="card" aria-labelledby="d_${d.id}"><h3 id="d_${d.id}">${esc(d.text)}</h3><p class="sub">${facts(laneName(p.lane), clock(p.t), t("ga_r_charge", { amount: money(p.price) }), t("ga_k_paid", { amount: money(p.paid) }), p.by ? t("ga_by", { name: NAME[p.by] ?? "" }) : "")}</p>${f ? `<p class="sub">${esc(t("ga_r_near", { n: num(f.near.length) }))}</p>` : ""}${state ? `<p>${esc(state)}</p>` : ""}
      ${d.state !== "open" ? "" : !boss() ? `<p class="sub">${esc(t("fd_ask_manager"))}</p>` : F.ask === d.id ? `${error("reason", "gReason")}${field("gReason", "reason", "ga_reason", t("ga_reason_hint"), F.reason)}<div class="acts">${btn("settle:yes", "ga_p_pl_back", true)}${btn("settle:no", "ga_p_pl_keep")}${btn("ask:", "cancel")}</div>` : `<div class="acts">${btn(`ask:${d.id}`, "ga_check", true)}</div>`}</section>`; }).join("")}`;
}
function dayView(): string {
  const from = now() - (now() % (24 * H)), m = P.income(SITE, from, now() + 1, me());
  if (!m.ok) return `<h2>${esc(t("ga_p_today"))}</h2>${noticeHtml(t, { level: "info", text: t("ga_d_money") })}`;
  const tile = (n: string, w: string): string => `<div class="tile"><strong>${esc(n)}</strong><span>${esc(t(w))}</span></div>`;
  return `<h2>${esc(t("ga_p_today"))}</h2><div class="tiles">${tile(num(m.openings!), "ga_r_openings")}${tile(money(m.charged!), "ga_r_charged_all")}${tile(money(m.taken!), "ga_r_taken_all")}${tile(money(m.given_back!), "ga_d_out")}</div>
    <section class="card" aria-labelledby="c_u"><h3 id="c_u">${esc(t("ga_r_by_hand"))}</h3>${m.unmatched!.length ? m.unmatched!.map((p) => `<div class="row"><div><strong>${esc(laneName(p.lane))}</strong><span class="sub">${facts(clock(p.t), p.by ? t("ga_by", { name: NAME[p.by] ?? "" }) : "", p.reason)}</span></div></div>`).join("") : `<p class="sub">${esc(t("ga_none"))}</p>`}</section>${boss() ? SIGNS.html(signs(), P.notices[SITE] ?? null) + insFindHtml({ t: (k, v) => t(k, v), esc, icon: (id) => icon(id), km: (n) => new Intl.NumberFormat(C.locale(), { style: "unit", unit: "kilometer" }).format(n), day: (iso) => C.date(Date.parse(iso)) }, FITTERS, [-1_283_300, 36_823_500], "gates") : ""}`;
}

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "gate.control_room", "Gate control room", { short_side: 768, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** The control room is a computer or a tablet on a stand, with a touch screen or with keys and no touch (catalog/devices.v1.json: the tablet); the panel chooses. */
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
let SHOWN = "";
/** What the live part of the screen says: it is drawn again only when that changes, so nobody loses a box they are typing in. */
const live = (): string => JSON.stringify([A.open().map((a) => { const s = A.state(a.id)!; return [a.id, s.state, s.call, s.again, a.works, Math.floor((now() - a.t) / 60)]; }), P.lanes.map((l) => [l.dir, P.sign(l.id), l.turn?.step])]);
function draw(): void { SHOWN = live(); drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): each tab and one lane; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH, step: S.view === "now" ? undefined : S.view } : null),
    state: S, keys: ["view", "lane"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function back(): void { if (TRAIL?.canBack()) { clear(); TRAIL.back(); } else { clear(); S.view = "now"; S.lane = ""; draw(); } }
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
  if (GATE.limited) return `${tabsHtml()}<p class="sub">${esc(t("ga_none"))}</p>`;            // the quiet view under duress: no lanes and no alerts
  if (S.view === "lane" && !P.lane(S.lane)) S.view = "now";
  const done = F.done ? noticeHtml(t, { level: "success", text: F.done }) : "";
  if (S.view === "lane") return `${done}${laneView()}`;
  return `${tabsHtml()}${done}${S.view === "now" ? nowView() : S.view === "spaces" ? spacesView() : S.view === "wrong" ? wrongView() : S.view === "roads" ? GR.html() : S.view === "reports" ? (boss() ? GX.html() : `<h2>${esc(t("ga_x_t"))}</h2>${noticeHtml(t, { level: "info", text: t("fd_ask_manager") })}`) : S.view === "setup" ? (boss() ? GS.html() : `<h2>${esc(t("ga_st_t"))}</h2>${noticeHtml(t, { level: "info", text: t("fd_ask_manager") })}`) : dayView()}`;
}
const tell = (at: string, word: string, how: string): void => { F.at = at; F.msg = t(word); F.how = t(how); };
/** Why something was not done, said beside the box it is about. */
function no(where: string, r: GtRes): void {
  const w: Record<string, readonly [string, string]> = { reason_missing: ["ga_need_reason", "ga_need_how"], needs_second: [S.view === "wrong" ? "ga_d_yours" : "ga_r_t_other", "fd_ask_manager"], not_empty: ["ga_r_t_full", "ga_r_t_again"], look_again: ["ga_r_t_slow", "ga_r_t_again"], somebody: ["ga_r_t_someone", "ga_r_t_again"], still_passing: ["ga_r_t_someone", "ga_r_t_again"],
    wait: ["ga_r_tries", "ga_r_tries_how"], not_found: ["ga_k_not_found", "fd_type_again"], not_seen: ["ga_r_not_seen", "ga_r_not_seen_how"], lane_closed: ["ga_p_not_done", "ga_s_again"], needs_internet: ["ga_r_far_net", "fd_go_online"] };
  const [word, how] = w[r.why ?? ""] ?? ["ga_p_not_done", "fd_ask_manager"]; tell(where, word, how);
}
function alertAct(a: string): boolean {
  const r = alertRead(a); if (!r) return false;
  if (r.what === "done" || r.what === "pass") OPEN = { id: r.id, what: r.what, text: "", missing: false };
  else if (r.what === "shut") OPEN = null;
  else if (r.what === "save") { if (A.step(r.id, "done", me(), { text: OPEN?.text ?? "" }) === "note_missing") OPEN = { id: r.id, what: "done", text: "", missing: true }; else OPEN = null; }
  else if (r.what === "to") { A.step(r.id, "pass", me(), { to: r.to }); OPEN = null; }
  else A.step(r.id, r.what as AlertDo, me());
  return true;
}
function act(a: string): void {
  const [k = "", v = ""] = a.split(":");
  if (k === "urgent") {                                             // never asks for a PIN, signed in or not
    F.urgent = v === "ask"; if (v === "all" || P.lane(v)) { P.urgent(v === "all" ? "all" : [v], "ambulance", GATE.open ? me() : null); for (const l of P.lanes) if (l.urgent) A.says(l.id, "opened"); }
    draw(); return;
  }
  if (GATE.act(a)) { if (!GATE.open) { clear(); F.done = ""; S.view = "now"; S.lane = ""; } return; }
  if (k === "back") { back(); return; }
  if (GATE.limited) { if (k === "view" && (ROOM_TABS as readonly string[]).includes(v)) S.view = v as View; draw(); return; }
  F.done = ""; F.msg = ""; F.how = ""; F.at = "";
  if (alertAct(a)) { draw(); return; }
  if (k === "sn") { if (boss()) SIGNS.act(a, signs(), P.notices[SITE] ?? null, (n) => P.setNotice(SITE, n, me()).ok); draw(); return; }
  const lane = S.lane, turned = (r: GtRes): void => { if (!r.ok) no("turn", r); };
  if (k === "gs") { GT.said(); if (boss() && S.view === "setup") GS.act(v, a.split(":")[2] ?? "", a.split(":")[3] ?? ""); draw(); return; }
  if (k === "gx") { if (boss()) { if (GX.act(v, a.split(":")[2] ?? "")) { S.view = "reports"; S.lane = ""; } } draw(); return; }
  if (k === "gz") { if (boss() && S.view === "setup") GZ.act(v, a.split(":")[2] ?? ""); draw(); return; }
  if (k === "gt") { if (boss() && S.view === "setup") GT.act(v, a.split(":")[2] ?? ""); draw(); return; }
  if (k === "gr") { if (S.view === "roads") GR.act(v, a.split(":")[2] ?? ""); draw(); return; }
  if (k === "view") { GS.clear(); GX.clear(); GR.clear(); GT.reset(); clear(); S.view = v as View; S.lane = ""; }
  else if (k === "lane") { clear(); S.view = "lane"; S.lane = v; }
  else if (k === "ask") { clear(); F.ask = v; }
  else if (k === "open") { const r = S.online ? P.remote(lane, me(), F.reason) : { ok: false, why: "needs_internet" }; if (r.ok) { A.asked(lane); SOON.push({ lane, at: Date.now() + 900, what: "opened" }, { lane, at: Date.now() + 4000, what: "closed" }); clear(); F.done = t("ga_opened"); } else no("reason", r); }
  else if (k === "shut") { const r = P.shut(lane, now(), now() + Number(v) * H, F.note, me()); if (r.ok) clear(); else no("note", r); }
  else if (k === "again") P.openAgain(lane, me());
  else if (k === "turn") turned(P.turnLane(lane, me()));
  else if (k === "empty") turned(P.turnEmpty(lane, !busy, !busy));
  else if (k === "confirm") turned(P.turnConfirm(lane, me()));
  else if (k === "lights") { const r = P.turnDone(lane, true); if (r.ok) F.done = t("ga_r_t_done"); else no("turn", r); }
  else if (k === "stopturn") P.turnStop(lane, me());
  else if (k === "serviced") A.serviced(lane, me());
  else if (k === "calm") P.endUrgent(lane, me());
  else if (k === "find") { const r = B.where({ site: SITE, ticket: `gt${plainDigits(F.ticket).replace(/\D/g, "")}` }, me()); F.found = ""; if (r.ok) F.found = t("ga_r_found", { level: r.level!, row: r.row!, n: num(r.no!) }); else no("ticket", r); }
  else if (k === "settle") { const r = P.settle(F.ask, v === "yes", F.reason, me()); if (r.ok) clear(); else no("reason", r); }
  draw();
}
/** The sample barriers and sensors speak by themselves, as real ones do. */
function lanes(): boolean {
  const due = SOON.filter((x) => Date.now() >= x.at); SOON = SOON.filter((x) => !due.includes(x));
  for (const x of due) { A.says(x.lane, x.what); if (x.what === "closed") for (const p of P.passed) if (p.lane === x.lane && p.went === null) P.through(p.id, 1); }
  if (S.ticks % 150 === 0) { for (const l of P.lanes) A.says(l.id, "ok"); refresh(); POWER.still(); }
  A.look(); ring(); REP.tick(); return live() !== SHOWN;
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", ...ROOM_TABS, "calm", "going", "done_note", "pass_on", "forced", "not_opening", "quiet_lane", "one_lane", "open_reason", "lane_shut", "shut_ask", "turn_empty", "turn_full", "turn_second", "turn_confirm", "turn_lights", "service_due", "on_battery", "battery_low", "guard_view", "car_found", "car_not_found", "decide", "sign_sheet", "sign_plates", "sign_stickers", "sign_write", "sign_empty", "set_hours", "set_prices", "set_special", "set_lane", "set_hold", "set_people", "set_person", "set_groups", "set_file", "set_look", "set_told", "rep_passages", "rep_found", "rep_none", "rep_money", "rep_full", "rep_week", "rep_weeks", "rep_report", "rep_ready", "rep_tell", "rep_told", "road_read", "road_no_plate", "road_trips", "road_bills", "road_cancel", "road_firms", "toll_site", "toll_busy", "toll_heavy", "way_site", "zone_site", "zone_time", "free_site", "shops", "shop_add", "shop_pack", "add_site", "set_spaces", "set_firms", "set_sold", "set_permit", "emergency_ask", "emergency", "locked_emergency"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); clear(); draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    if (k === "locked_emergency") { GATE.lockNow(); clear(); act("urgent:ask"); return; }
    if (k === "guard_view") { GATE.lockNow(); GATE.goAfterPin(() => { seed(); act(`lane:${OUT}`); draw(); }); draw(); return; }   // sign in as Paul to see what a guard sees
    GATE.goAfterPin(() => { seed(); S.view = "now"; S.lane = ""; const help = A.alerts[0]!.id;
      if ((ROOM_TABS as readonly string[]).includes(k)) act(`view:${k}`);
      if (k.startsWith("road_")) { act("view:roads"); if (k === "road_no_plate") act("gr:look:u1"); if (k === "road_trips") act("gr:part:trips"); if (k === "road_bills" || k === "road_cancel") { act("gr:part:bills"); act("gr:make"); } if (k === "road_cancel") { const x = ROAD.bills.at(-1)!.id; act(`gr:ask:${x}`); act(`gr:cancel:${x}`); } if (k === "road_firms") { ROAD.billTrips(); act("gr:part:firms"); } }
      if (k === "shops" || k.startsWith("shop_")) { act("view:setup"); act("gs:part:shops"); if (k === "shop_add") { act("gz:ask:shop"); act("gz:shop"); } if (k === "shop_pack") act("gz:ask:pack"); }
      if (["toll_site", "toll_busy", "toll_heavy", "way_site", "zone_site", "zone_time", "free_site", "add_site"].includes(k)) {
        act("view:setup"); act("gs:part:site"); act("gt:ask:site"); const kind = k.startsWith("toll") ? "toll" : k === "way_site" ? "road" : k.startsWith("zone") ? "zone" : k === "free_site" ? "private" : ""; if (kind) act(`gt:kind:${kind}`);
        if (kind) { GT.input("gt_sname", "Hill Road"); GT.input("gt_sprice", "3"); if (kind === "zone") for (const d of [0, 1, 2, 3, 4]) act(`gt:day:${d}`); act("gt:site"); act("gs:part:prices"); } if (k === "toll_busy") { act("gt:ask:busy"); act("gt:day:0"); GT.input("gt_pct", "150"); act("gt:busy"); act("gt:ask:busy"); } if (k === "toll_heavy") { act("gt:ask:heavy"); GT.input("gt_kg", "12000"); GT.input("gt_add", "5"); act("gt:heavy"); GT.input("gt_clean", "50"); act("gt:x"); } if (k === "zone_time") act("gt:ask:zone"); }
      if (k.startsWith("rep_")) { act("view:reports"); const since = (): void => { REP.weekly[SITE] = { since: now() - 15 * 24 * H, to: ["m1", "o1"], by: "o1" }; REP.tick(); };
        if (k === "rep_passages") act("gx:span:7"); if (k === "rep_found") { GX.input("gx_text", "LK 204 A"); act("gx:find"); } if (k === "rep_none") { GX.input("gx_text", "Nobody"); act("gx:find"); } if (k === "rep_money") { act("gx:part:money"); act("gx:span:7"); } if (k === "rep_full") { act("gx:part:full"); act("gx:span:7"); }
        if (k === "rep_week") { act("gx:part:week"); act("gx:weekly:on"); } if (k === "rep_weeks") { since(); act("gx:part:week"); } if (k === "rep_report") { since(); act(`gx:week:${REP.weeks.at(-1)!.id}`); } if (k === "rep_ready") { since(); act("view:now"); } if (k === "rep_tell") { act("gx:part:tell"); act("gx:tell"); } if (k === "rep_told") { TELL.tell(SITE, t("ga_x_tell_eg"), 3, "o1"); act("gx:part:tell"); } }
      if (k.startsWith("set_")) { act("view:setup"); const part = { set_hours: "site", set_prices: "prices", set_special: "prices", set_lane: "lanes", set_hold: "lanes", set_people: "people", set_person: "people", set_groups: "groups", set_file: "file", set_look: "look", set_told: "told", set_spaces: "bays", set_firms: "firms", set_sold: "sold", set_permit: "sold" }[k]!; act(`gs:part:${part}`);
        if (k === "set_hours") { SET.site(SITE, { hours: [{ days: [0, 1, 2, 3, 4], from_min: 360, to_min: 1_320 }] }, "o1"); act("gs:ask:hours"); act("gs:day:5"); } if (k === "set_prices") { GS.input("gs_first", "3"); act("gs:x"); } if (k === "set_special") { act("gs:ask:special"); act("gs:day:5"); act("gs:day:6"); GS.input("gs_spname", t("ga_st_special_eg")); act("gs:special"); act("gs:ask:special"); }
        if (k === "set_spaces") { B.allowWide("LK 317 B", "o1"); act("gs:ask:row"); } if (k === "set_firms") act("gs:ask:firm"); if (k === "set_sold") act("gs:ask:item"); if (k === "set_permit") { act(`gs:open:${HOME.areas[0]!.id}`); act("gs:ask:area"); }
        if (k === "set_lane") act(`gs:open:${IN}`); if (k === "set_hold") { SET.hold(BOTH, { hours: 4, note: t("ga_st_hold_eg") }, "o1"); act(`gs:hold:${OUT}`); GS.input("gs_hold", "week"); } if (k === "set_people") act(`gs:open:${P.accounts[0]!.id}`); if (k === "set_person") act("gs:ask:person"); if (k === "set_groups") { SET.setGroup({ name: t("ga_st_group_eg"), hours: [{ days: [0, 1, 2, 3, 4], from_min: 360, to_min: 600 }], lanes: [IN, OUT] }, "o1"); act("gs:ask:group"); }
        if (k === "set_file") { SET.read([["Ama Mensah", "LK 712 C", "", ""], ["Kofi", "", "", ""], ["Efua", "LK 900 Z", "", ""], ["Yaw", "LK 713 C", "TAG-0101", ""]], SITE); act("gs:x"); } if (k === "set_look") { P.lookOut({ plate: "LK 317 B", note: t("ga_st_look_eg") }, "o1"); act("gs:x"); } }
      if (k === "calm") for (const x of A.alerts) { A.step(x.id, "going", me()); A.step(x.id, "done", me(), { text: "ok" }); }
      if (["going", "done_note", "pass_on"].includes(k)) act(`al:going:${help}`); if (k === "done_note") { act(`al:done:${help}`); act(`al:save:${help}`); } if (k === "pass_on") act(`al:pass:${help}`);
      if (k === "forced") { SHIFT = -20; A.says(BOTH, "opened"); SHIFT = 0; } if (k === "not_opening") { SHIFT = -30; A.asked(BOTH); SHIFT = 0; A.look(); } if (k === "quiet_lane") { SHIFT = -400; A.lanes.get(BOTH)!.heard = now(); SHIFT = 0; A.look(); }
      if (["one_lane", "open_reason", "lane_shut", "shut_ask", "service_due", "emergency"].includes(k)) act(`lane:${IN}`);
      if (k === "open_reason") { act("ask:open"); act("open"); } if (k === "shut_ask" || k === "lane_shut") { act("ask:shut"); if (k === "lane_shut") F.note = t("ga_r_why_hint"); act("shut:1"); }
      if (k.startsWith("turn_")) { act(`lane:${BOTH}`); if (k === "turn_confirm" || k === "turn_lights") P.turnLane(BOTH, me() === "o1" ? "m1" : "o1"); else act("turn"); busy = k === "turn_full"; if (k !== "turn_empty") act("empty"); if (k === "turn_lights") act("confirm"); }
      if (k === "on_battery") cut(48, 45); if (k === "battery_low") cut(9, 6);
      if (k === "service_due") A.lanes.get(IN)!.opens = 100_000;
      if (k === "car_found" || k === "car_not_found") { act("view:spaces"); F.ticket = k === "car_found" ? TICKET.slice(2) : "999"; act("find"); }
      if (k === "decide") { act("view:wrong"); act(`ask:${P.disputes[0]?.id ?? ""}`); act("settle:yes"); }
      if (k.startsWith("sign_")) { act("view:day"); SIGNS.show(k, act); }
      if (k === "emergency_ask") act("urgent:ask"); if (k === "emergency") act(`urgent:${IN}`);
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const f = el.dataset["field"] ?? "", v = plain(el.value).slice(0, 300);
    if (f.startsWith("sn:")) { SIGNS.input(f, v); return; } if (f.startsWith("gs_")) { GS.input(f, v); return; } if (GX.input(f, v) || f.startsWith("gx_")) return; if (f.startsWith("gt_")) { GT.input(f, v); return; } if (GZ.input(f, v)) return; if (f.startsWith("gr_")) { GR.input(f, v); return; }
    if (f === "al_text" && OPEN) OPEN.text = v; else if (f === "reason" || f === "note" || f === "ticket") F[f] = v; });
  document.addEventListener("change", (e) => { const el = e.target as HTMLSelectElement, p = el.dataset?.["pick"] ?? "", f0 = (e.target as HTMLInputElement).files?.[0]; if (f0 && el.dataset["file"] === "people" && boss()) GS.file(f0); if ((p.startsWith("sn:") && SIGNS.input(p, el.value)) || (p.startsWith("gs_") && GS.input(p, el.value)) || GX.input(p, el.value) || GT.input(p, el.value)) draw(); if (p === "site" && P.site(el.value) && !GATE.limited) { SITE = el.value; clear(); GT.reset(); draw(); } });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); P.online = S.online; if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); const l = lanes(); if (GATE.tick() || (l && GATE.open && !(document.activeElement instanceof HTMLInputElement && $("#screen").contains(document.activeElement)))) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
