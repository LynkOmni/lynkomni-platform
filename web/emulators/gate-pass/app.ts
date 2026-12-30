/** LynkGate Pass on a person's own phone (build section 9; GATE UPDATE, master blueprint section 90, emulator gate.pass;
 *  account.lynkomni.com/passes): open my gate, balance and top-up, a season permit, visitors, my parked car, valet, toll
 *  roads paid by this phone, my trips and a charge that is wrong. A person sees only what is theirs. Codes work at the gate with no internet; opening, paying and changing need
 *  it, and a payment counts only when its provider answers. The buttons beside it play the site. The real rules are ts/src/gatemine.ts
 *  on ts/src/gatelive.ts. Sample data only. */
import { hardwareNoneHtml } from "../../../ts/src/devicenote.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, plain, panelChange, panelHtml, stateButtons, pageWaiting } from "../../../ts/src/emulator.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import type { UserState } from "../../../ts/src/pos.js";
import { DeviceMode, wireDevice, deviceChoiceHtml } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { wireNotices } from "../../../ts/src/errorbox.js";
import { LiveGate } from "../../../ts/src/gatelive.js";
import { LiveGatePlace } from "../../../ts/src/gateplacelive.js";
import { LiveMyGates } from "../../../ts/src/gatemine.js";
import { LiveRoadCharge } from "../../../ts/src/gateroadlive.js";
import { LiveGateHome } from "../../../ts/src/gatehomelive.js";
import { gateHome } from "../../../ts/src/gatehome.js";
import { LiveGateSpots } from "../../../ts/src/gatespotslive.js";
import { LiveFreeFlow } from "../../../ts/src/gateflowlive.js";
import { LiveGateShops } from "../../../ts/src/gateshoplive.js";
import { gateShop } from "../../../ts/src/gateshop.js";
import { wireEmails } from "../../../ts/src/emailfield.js";
import { gpAct, gpFresh, gpHtml } from "../../../ts/src/gatepass.js";
import type { GpLook, GpTab } from "../../../ts/src/gatepass.js";
import { FleetMap } from "../../../ts/src/fleetmap.js";
import { gmShow } from "../../../ts/src/gatemap.js";
import { mrWay } from "../../../ts/src/maproad.js";
import { mwLand } from "../../../ts/src/mapworld.js";
import type { LocPlace } from "../../../ts/src/location.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";

declare const DATA: Build;
const S: PanelState & { ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <E extends HTMLElement>(sel: string): E => document.querySelector(sel) as E;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });

// ---- the real engine, with sample places: an estate, a car park and a hotel
const H = 3600, PLATE = "LK 204 A";
let SHIFT = 0;
const now = (): number => Math.floor(Date.now() / 1000) + SHIFT;
/** The country's own clock, as seconds from UTC, so a visitor's day starts and ends where the gate is. */
const offset = (): number => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: C.pack().tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(now() * 1000).map((x) => [x.type, Number(x.value)])); return Math.round((Date.UTC(p["year"]!, p["month"]! - 1, p["day"], p["hour"], p["minute"]) / 1000 - now()) / 900) * 900; };
let G: LiveGate, PL: LiveGatePlace, M: LiveMyGates, HOME: GpLook["home"], AREA = "", OTHER = "", PARK = "", B: LiveGateSpots, HOM: LiveGateHome, SITES: Record<string, string> = {}, LANE = { in: "", out: "" };
/** Toll roads by phone. The sample roads have made-up names; the drives come from the buttons beside the phone. */
const ROADS = [{ id: "r1", name: "Hill Road", metres: 11_132 }, { id: "r2", name: "River Bridge", metres: 2_400 }, { id: "r3", name: "Coast Road", metres: 24_800 }];
let RD: LiveRoadCharge, SEQ = 0, QUEUE: { seq: number; stretch: string; t: number; sure: boolean }[] = [];
const drive = (stretch: string, at: number, sure: boolean): void => { if (!RD.vehicles.some((v) => v.id === PLATE && v.stopped === null)) return; QUEUE.push({ seq: ++SEQ, stretch, t: at, sure }); sendDrives(); };
/** Drives wait on the phone without the internet and go by themselves when it is back: only the road and the time. */
const sendDrives = (): void => { if (!S.online) return; for (const q of QUEUE) RD.driven({ device: "phone", ...q }); QUEUE = []; };
const startRoad = (): { ok: boolean; why?: string } => RD.join({ vehicle: PLATE, driver: "me", cls: "car", reader: "phone", device: "phone", yes: true });
/** Hours a shop gives, and bills from roads without gates (ts/src/gateshop.ts). */
let KS: LiveGateShops, FR: LiveFreeFlow;
let F = gpFresh(), PAY: { id: string; at: number } | null = null;
function seed(): void {
  const who = [{ id: "m1", role: "manager" }, { id: "v1", role: "guard" }, { id: "me", role: "resident" }];
  SHIFT = 0; const off = offset(); G = new LiveGate(who, "sample", now, "Max", off); PL = new LiveGatePlace(G); F = gpFresh(); PAY = null;
  const cur = C.pack().currency, estate = G.addSite({ name: "Palm Court", kind: "private", currency: cur }, "m1").id!, park = G.addSite({ name: "City Car Park", kind: "parking", currency: cur, spaces: 60, exit_s: 900, parking: { free_s: 900, steps: [{ up_to_s: H, price: 200 }, { up_to_s: 3 * H, price: 500 }], block_s: H, block: 100, day_max: 1500 } }, "m1").id!;
  SITES = { [estate]: "Palm Court", [park]: "City Car Park" };
  const gate = G.addLane({ site: estate, name: "1", dir: "in", types: ["plate", "qr"] }, "m1").id!, home = G.addAccount({ name: "Me", kind: "allowed", site: estate, plates: [PLATE], until: now() + 300 * 24 * H }, "m1").id!;
  LANE = { in: G.addLane({ site: park, name: "1", dir: "in", types: ["plate"] }, "m1").id!, out: G.addLane({ site: park, name: "2", dir: "out", types: ["plate", "manual"] }, "m1").id! };
  const wallet = G.addAccount({ name: "Me", kind: "prepaid", site: park, plates: ["LK 317 B"], low: 1000 }, "m1").id!;
  M = new LiveMyGates(G, PL, "me", [home, wallet], [], "41"); HOME = { account: home, lane: gate, site: estate };
  G.account(wallet)!.balance = 2000;
  for (const [back, hours] of [[50, 2], [26, 5]] as const) { SHIFT = -back * H; G.arrive(LANE.in, { plate: "LK 317 B" }); G.through(G.open(LANE.in).id!, 1); SHIFT = -(back - hours) * H; G.arrive(LANE.out, { plate: "LK 317 B" }); const o = G.open(LANE.out); if (o.id) G.through(o.id, 1); }
  SHIFT = -Math.round(2.4 * H); G.arrive(LANE.in, { plate: PLATE }); const s = G.open(LANE.in); G.through(s.id!, 1); M.stays.push(s.ticket!); SHIFT = 0;
  PARK = park; B = new LiveGateSpots(G); B.addRow({ site: park, level: "1", row: "A", first: 1, count: 8, kind: "any", walk_m: 20 }, "m1"); B.addRow({ site: park, level: "1", row: "E", first: 1, count: 3, kind: "charging", walk_m: 15 }, "m1"); HOM = new LiveGateHome(M, B); HOM.desk.tell(HOME!.site, t("ga_x_tell_eg"), 3, "m1"); GH.reset();
  PL.park({ site: park, code: "41", spot: "B4", before: ["1", "2", "3", "4"] }, "v1");
  SEQ = 0; QUEUE = []; RD = new LiveRoadCharge(ROADS, { classes: { car: 0 }, per_km: { car: 12 } }, who, now);
  KS = new LiveGateShops(G); for (const [n, p] of [[10, 1500], [50, 6000]] as const) KS.addPack({ site: park, hours: n, price: p }, "m1");
  FR = new LiveFreeFlow([{ id: "a", at_m: 0 }, { id: "b", at_m: 24_000 }], { classes: { car: 0 }, per_km: { car: 25 } }, { single_m: 6_000, pay_days: 21, remind_days: 10, late_fee: 500, parts: 4 }, "sample", who, now); SHO.reset();
  AREA = PL.addArea({ site: park, name: "A", permits: 1, days: 30, price: 3000 }, "m1").id!; OTHER = PL.ask(AREA, "x", "LK 880 X").id!;
}
/** Where the sample's places are, and the ends of its toll roads; the line between them is the map's own road. */
const SPOTS: Record<string, LocPlace> = { "Palm Court": [-1_262_000, 36_803_000], "City Car Park": [-1_285_500, 36_821_500] }, ENDS: Record<string, readonly [LocPlace, LocPlace]> = { r1: [[-1_264_500, 36_806_500], [-1_300_500, 36_786_000]], r2: [[-1_292_000, 36_832_000], [-1_309_000, 36_846_000]], r3: [[-1_272_000, 36_836_000], [-1_247_000, 36_868_000]] };
let LINES: Record<string, LocPlace[]> | null = null;
const MAP: FleetMap = new FleetMap({ t: (k, v) => t(k, v), all: () => t("ga_mp_all"), dark: () => S.dark, locale: () => C.locale(), home: () => ({ country: C.pack().sample ? "" : C.pack().code, zone: C.pack().tz }) });
function onMap(el: HTMLElement): void {
  const slot = el.querySelector<HTMLElement>("[data-gatemap]"); if (!slot) return; LINES ??= Object.fromEntries(ROADS.map((r) => [r.id, mrWay(mwLand(), ...ENDS[r.id]!, now()).line]));
  const show = gmShow(ROADS.map((r) => ({ id: r.id, name: r.name, line: LINES![r.id]! })), Object.values(SITES).map((n) => ({ id: n, name: n, at: SPOTS[n]! })), t); if (show) MAP.show(slot, show);
}
/** What a person looks after by themselves; every rule is in ts/src/gatehomelive.ts. */
const MAIL = { t }, GH = gateHome({ t: (k, v) => t(k, v), esc, num: (n) => new Intl.NumberFormat(C.locale()).format(n), money: (n) => C.money(n), decimals: () => new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2, clock: (s) => C.clock(s * 1000), date: (s) => C.date(s * 1000), hours: (m) => new Intl.DateTimeFormat(C.locale(), { timeStyle: "short", timeZone: "UTC" }).format(new Date(m * 60_000)), weekday: (d) => new Intl.DateTimeFormat(C.locale(), { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 5 + d))), long: (n) => new Intl.NumberFormat(C.locale(), { style: "unit", unit: "hour", unitDisplay: "long" }).format(n), chip: (s) => chip(s),
  online: () => S.online, siteName: (id) => SITES[id] ?? "", home: () => ({ site: HOME!.site, account: HOME!.account }), park: () => PARK, email: MAIL, out: () => ({ lang: S.lang, dir: document.getElementById("screen")?.dir === "rtl" ? "rtl" : "ltr" }), redraw: () => draw(), H: () => HOM });
const SHO = gateShop({ t: (k, v) => t(k, v), esc, icon: (id) => icon(id), num: (n) => new Intl.NumberFormat(C.locale()).format(n), money: (n) => C.money(n), long: (n) => new Intl.NumberFormat(C.locale(), { style: "unit", unit: "hour", unitDisplay: "long" }).format(n), clock: (s) => C.clock(s * 1000), date: (s) => C.date(s * 1000), online: () => S.online, me: () => "me", ways: () => look().ways, siteName: (id) => SITES[id] ?? "", G: () => G, K: () => KS, plate: () => PLATE, F: () => FR });
/** A sample drive on a road without gates: read at both ends, then billed. */
const billed = (id: string, days: number): void => { for (const [point, at] of [["a", 0], ["b", 1_200]] as const) FR.read({ id: `${id}${point}`, point, t: now() - days * 24 * H + at, plate: PLATE, sure: 100 }); const was = SHIFT; SHIFT -= (days - 1) * 24 * H; FR.billTrips(); SHIFT = was; };
const look = (): GpLook => ({ more: { ...GH, shop: SHO.shop, bills: SHO.bills }, map: true, t, esc, icon: (id) => icon(id), money: (n) => C.money(n), clock: (s) => C.clock(s * 1000), date: (s) => C.date(s * 1000), online: S.online, home: HOME, area: AREA, siteName: (id) => SITES[id] ?? "",
  road: { r: RD, vehicle: PLATE, name: (id) => ROADS.find((x) => x.id === id)?.name ?? "", km: (m) => new Intl.NumberFormat(C.locale(), { style: "unit", unit: "kilometer", maximumFractionDigits: 1 }).format(m / 1000), waiting: QUEUE.length, start: startRoad },
  ways: ([["contactless", "method_card", "card", "ui-pay-card"], ["mobile_money", "method_mobile_money", "mobile_money", "ui-pay-mobile-money"]] as const).filter(([, , m]) => C.methodOk(m, S.realUser)).map(([way, label, , i]) => ({ way, label, icon: i })) });

const DM = new DeviceMode(DEVICES, "smartphone");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => null, back: () => undefined, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
const WAIT = new PageWait();
const roadAsked = () => RD.lines.find((l) => l.asked?.state === "open");
function draw(): void {
  const el = $("#screen"), top = el.scrollTop; DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); G.online = S.online; sendDrives();
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned);
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  el.innerHTML = `<p class="qp-addr" dir="ltr">account.lynkomni.com/passes</p>${S.online ? "" : `<p class="notice" role="status">${esc(t("ga_p_offline"))}</p>`}${gpHtml(M, F, look())}`;
  onMap(el); el.scrollTop = top; wireNotices(el); wireEmails(el, MAIL);
  const car = M.car(), open = M.trips().some((p) => M.dispute(p.id)?.state === "open") || !!roadAsked(), joined = RD.vehicles.some((v) => v.id === PLATE && v.stopped === null), tl = $("#till"); applyRoot(tl, W);
  const b = (a: string, k: string, off: boolean): string => `<button type="button" data-act="site:${a}"${off ? " disabled" : ""}>${esc(t(k))}</button>`;
  tl.innerHTML = `<h3>${esc(t("ga_p_play"))}</h3><div class="tbtns">${b("ask", "ga_h_pl_ask", HOM.waiting().length > 0)}${b("came", "ga_h_pl_came", !M.invited().some((q) => !q.cancelled && !q.weekly && !q.used.length && q.from - 1800 <= now() && now() < q.until))}${b("car", "ga_p_pl_car", car?.state !== "asked")}${b("permit", "ga_p_pl_permit", !PL.permits.some((p) => p.id === OTHER && p.state !== "ended"))}${b("drive", "ga_o_pl_drive", !joined)}${b("weak", "ga_o_pl_weak", !joined)}${b("back", "ga_p_pl_back", !open)}${b("keep", "ga_p_pl_keep", !open)}</div>`;
  pageWaiting(WAIT, S, el, t, draw);
}
function act(a: string): void {
  if (a.startsWith("site:")) { F.good = ""; F.msg = ""; }
  if (a.startsWith("gq:")) { const [, k = "", v = ""] = a.split(":"), id = SHO.act(k, v); if (id) PAY = { id, at: Date.now() }; draw(); return; } if (!PAY) SHO.quiet();
  if (GH.act(a)) { const id = GH.fresh(); if (id) { F.open = id; F.good = "ga_p_made"; F.msg = ""; } else if (F.tab === "passes") F.good = ""; }
  else if (a === "site:ask") { HOM.ask(HOME!.site, "Yaw Boateng", "v1"); F.tab = "gate"; }
  else if (a === "site:came") { const p = M.invited().find((q) => !q.cancelled && !q.weekly && !q.used.length && q.from - 1800 <= now() && now() < q.until); if (p) { G.turnBack(HOME!.lane, "v1"); G.arrive(HOME!.lane, { qr: G.passQr(p.id)! }); const o = G.open(HOME!.lane); if (o.id) G.through(o.id, 1); F.tab = "gate"; } }
  else if (a.startsWith("gp:")) { if (F.tab === "gate" && a.startsWith("gp:tab:") && a !== "gp:tab:gate") HOM.read(); const id = gpAct(a, M, F, look(), PLATE); if (id) PAY = { id, at: Date.now() }; }
  else if (a === "site:car") { const c = G.codeOf("VALET41"), v = PL.valet.find((x) => x.code === c && x.state === "asked"); if (v) PL.brought(v.id, ["1", "2", "3", "4"], "v1"); }
  else if (a === "site:permit") PL.stop(OTHER, "m1");
  else if (a === "site:drive" || a === "site:weak") { const n = SEQ % ROADS.length; SHIFT += 1200; drive(ROADS[n]!.id, now() - 60, a === "site:drive"); F.tab = "road"; }
  else if ((a === "site:back" || a === "site:keep") && roadAsked()) { const l = roadAsked()!; RD.settle(l.id, a === "site:back", `${ROADS.find((x) => x.id === l.stretch)!.name}, ${C.clock(l.t * 1000)}`, "m1"); }
  else if (a === "site:back" || a === "site:keep") { const d = G.disputes.find((x) => x.state === "open"); if (d) G.settle(d.id, a === "site:back", t("ga_l_out", { time: C.clock(G.passed.find((p) => p.id === d.passed)!.t * 1000) }), "m1"); }
  draw(); if (/^(gh:make|gp:show)/.test(a)) document.querySelector(".gp-qr")?.scrollIntoView({ block: "nearest" });
}
/** The provider's answer, a moment later (a sample answer here): only that pays, adds money or makes a permit. */
function provider(): boolean {
  if (!PAY || !S.online || Date.now() - PAY.at < 1800) return false;
  const ok = !S.fail, id = PAY.id; PAY = null; if (SHO.answered(id, ok)) return true; F.way = "";
  if (id === "renew") { const p = M.permit(AREA); if (ok && p) PL.renew(p.id, p.price ?? 3000); } else if (id === "permit") { const p = M.permit(AREA); if (ok && p) PL.take(p.id, 3000, "m1"); } else G.answered(id, ok);
  if (ok) Object.assign(F, { pay: "", adding: false, text: "" }); else F.msg = "ga_k_failed";
  return true;
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "fail", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + deviceChoiceHtml(DM, t) + hardwareNoneHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["passes", "gate_opened", "visitor", "no_name", "delivery", "every_week", "family_key", "send_pass", "pass_sent", "my_gate", "at_gate", "came_in", "hired_car", "company", "keep_space", "space_kept", "permit_renew", "permit_stop", "top_up", "how_to_pay", "paying", "failed", "permit_line", "permit_free", "my_car", "place_kept", "paid", "car_coming", "car_ready", "no_car", "road_ask", "road_no", "road_on", "road_sure", "road_not", "road_wrong", "road_sent", "road_back", "road_stopped", "road_offline", "my_trips", "wrong", "sent", "given_back", "stays", "shop", "shop_given", "shop_no_car", "shop_buy", "shop_paying", "shop_bought", "bills", "bills_parts", "bills_plan", "bills_part_paid", "bills_missed", "bills_paid", "offline"], (k) => {
    S.online = true; S.fail = false; seed(); const go = (tab: GpTab): void => act(`gp:tab:${tab}`), acc = M.accounts().find((a) => a.kind === "prepaid")!.id, charge = M.trips().find((p) => p.price > 0)!.id;
    if (k === "gate_opened") act("gp:gate"); const who = (): void => { GH.input("name", "Esi Owusu"); act("gh:make"); }; if (["visitor", "send_pass", "pass_sent", "came_in"].includes(k)) who(); if (k === "no_name") act("gh:make");
    if (k === "delivery") { act("gh:kind:delivery"); act("gh:day:other"); } if (k === "every_week") { act("gh:kind:weekly"); act("gh:wd:1"); act("gh:wd:4"); who(); act("gh:kind:weekly"); } if (k === "family_key") { act("gh:kind:family"); who(); }
    if (k === "send_pass") act(`gh:send:${M.invited()[0]!.id}`); if (k === "pass_sent") { act(`gh:send:${M.invited()[0]!.id}`); GH.input("email", "esi@example.com"); act(`gh:mail:${M.invited()[0]!.id}`); }
    if (k === "came_in") act("site:came"); if (k === "at_gate") act("site:ask"); if (["my_gate", "hired_car", "company"].includes(k)) { if (k === "company") { PL.addTenant({ site: HOME!.site, name: "Kwame Tailors", people: ["me"], vehicles: 4, visitors_day: 6 }, "m1"); PL.tenantVehicle(t("ga_h_van"), "LK 777 T", "me"); } go("gate"); } if (k === "hired_car") { GH.input("cplate", "LK 555 H"); GH.input("clong", "3"); act("gh:car"); }
    if (k === "keep_space" || k === "space_kept") { go("car"); act("gh:ask:keep"); } if (k === "space_kept") { act("gh:day:tomorrow"); GH.input("kplate", "LK 555 H"); act("gh:keep"); }
    if (k === "permit_renew" || k === "permit_stop") { act("gp:ask"); act("site:permit"); const p = M.permit(AREA)!; PL.take(p.id, 3000, "m1"); if (k === "permit_renew") SHIFT = 25 * 24 * H; else act("gp:permitstop"); draw(); }
    if (["top_up", "how_to_pay", "paying", "failed"].includes(k)) act(`gp:top:${acc}`); if (["how_to_pay", "paying", "failed"].includes(k)) act("gp:add:2000"); if (k === "paying") act("gp:way:mobile_money"); if (k === "failed") F.msg = "ga_k_failed";
    if (k === "permit_line" || k === "permit_free") act("gp:ask"); if (k === "permit_free") act("site:permit");
    if (["my_car", "place_kept", "paid", "car_coming", "car_ready", "no_car"].includes(k)) go("car"); if (k === "place_kept") { F.spot = t("ga_p_spot_hint"); act("gp:spot"); }
    if (k === "paid") { const p = M.pay("mobile_money"); G.answered(p.id!, true); } if (k === "car_coming" || k === "car_ready") act("gp:bring"); if (k === "car_ready") act("site:car"); if (k === "no_car") { M.stays = []; M.valet = null; }
    if (["my_trips", "wrong", "sent", "given_back", "stays"].includes(k)) go("trips"); if (["wrong", "sent", "given_back", "stays"].includes(k)) act(`gp:wrong:${charge}`);
    if (["sent", "given_back", "stays"].includes(k)) { F.text = t("ga_p_wrong_hint"); act("gp:send"); } if (k === "given_back") act("site:back"); if (k === "stays") act("site:keep");
    if (k.startsWith("road_")) {
      go("road"); if (k === "road_no") act("gp:roadno");
      if (!["road_ask", "road_no"].includes(k)) { SHIFT = -26 * H; startRoad(); SHIFT = 0; drive("r1", now() - 25 * H, true); drive("r2", now() - 5 * H, true); act("gp:tab:road"); }
      if (["road_sure", "road_not"].includes(k)) { drive("r3", now() - H, false); if (k === "road_not") act(`gp:notdrove:${RD.lines.at(-1)!.id}`); else draw(); }
      if (["road_wrong", "road_sent", "road_back"].includes(k)) act(`gp:wrong:${RD.lines[1]!.id}`); if (k === "road_wrong") act("gp:sendroad"); if (k === "road_sent" || k === "road_back") { F.text = t("ga_p_wrong_hint"); act("gp:sendroad"); } if (k === "road_back") act("site:back");
      if (k === "road_stopped") act("gp:roadstop"); if (k === "road_offline") { S.online = false; act("site:drive"); }
    }
    if (k.startsWith("shop")) {
      KS.addShop({ site: PARK, name: "Kwame Tailors", people: ["me"] }, "m1"); KS.answered(KS.buy(KS.packs[0]!.id, "mobile_money", "me").id!, true); go("gate"); if (k !== "shop") { SHO.input("code", PLATE); if (k === "shop_no_car") SHO.input("code", "999"); act("gq:give"); }
      if (["shop_buy", "shop_paying", "shop_bought"].includes(k)) act(`gq:buy:${KS.packs[1]!.id}`); if (k === "shop_paying" || k === "shop_bought") act("gq:way:mobile_money"); if (k === "shop_bought" && PAY) { SHO.answered(PAY.id, true); PAY = null; draw(); }
    }
    if (k.startsWith("bills")) {
      billed("x", 6); billed("y", 4); go("road"); const yes = (): void => { act("gq:way:mobile_money"); if (PAY) { SHO.answered(PAY.id, true); PAY = null; } draw(); }; if (k === "bills_paid") { act("gq:pay:all"); yes(); }
      if (["bills_parts", "bills_plan", "bills_part_paid", "bills_missed"].includes(k)) { act("gq:pay:parts"); act("gq:parts:3"); } if (["bills_plan", "bills_part_paid", "bills_missed"].includes(k)) act("gq:plan"); if (k === "bills_part_paid" || k === "bills_missed") yes(); if (k === "bills_missed") for (const n of [28, 40]) { SHIFT = n * 24 * H; FR.tick(); act("gq:stop"); }
    }
    if (k === "offline") S.online = false; $("#screen").scrollTop = 0; draw(); if (k === "visitor") document.querySelector(".gp-qr")?.scrollIntoView({ block: "nearest" });
  });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement, q = /^gq:(\w+)$/.exec(el.dataset["in"] ?? "")?.[1]; if (q) { SHO.input(q, plain(el.value)); return; } const g = /^gh:(\w+)$/.exec(el.dataset["in"] ?? "")?.[1]; if (g) { GH.input(g, plain(el.value)); if (g === "note") { const b = document.querySelector<HTMLButtonElement>("[data-act=\"gh:note\"]"); if (b) b.classList.add("primary"); } return; } const k = /^gp:(spot|text)$/.exec(el.dataset["in"] ?? "")?.[1] as "spot" | "text" | undefined; if (k) F[k] = plain(el.value).slice(0, 200); });
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("change", (e) => { const el = e.target as HTMLSelectElement, k = el.dataset?.["pick"]; if (k?.startsWith("gh:")) GH.input(k.slice(3), el.value); });
  $("#panel").addEventListener("change", (e) => {
    const el = e.target as HTMLInputElement & HTMLSelectElement; if (DEV.change(el)) return;
    const was = S.country; if (panelChange(el, S, DATA)) panel(); if (S.country !== was) seed(); draw();
  });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); const sent = S.ticks % 5 === 0 && GH.taken(); if (provider() || sent) draw(); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 380);
  $("#panel").addEventListener("change", () => fitToWidth($("#rig"), S.turn === "sideways" ? 700 : Number($("#rig").dataset["width"]) || 380));
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);

/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
