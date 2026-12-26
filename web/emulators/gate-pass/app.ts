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
let G: LiveGate, PL: LiveGatePlace, M: LiveMyGates, HOME: GpLook["home"], AREA = "", OTHER = "", SITES: Record<string, string> = {}, LANE = { in: "", out: "" };
/** Toll roads by phone. The sample roads have made-up names; the drives come from the buttons beside the phone. */
const ROADS = [{ id: "r1", name: "Hill Road", metres: 11_132 }, { id: "r2", name: "River Bridge", metres: 2_400 }, { id: "r3", name: "Coast Road", metres: 24_800 }];
let RD: LiveRoadCharge, SEQ = 0, QUEUE: { seq: number; stretch: string; t: number; sure: boolean }[] = [];
const drive = (stretch: string, at: number, sure: boolean): void => { if (!RD.vehicles.some((v) => v.id === PLATE && v.stopped === null)) return; QUEUE.push({ seq: ++SEQ, stretch, t: at, sure }); sendDrives(); };
/** Drives wait on the phone without the internet and go by themselves when it is back: only the road and the time. */
const sendDrives = (): void => { if (!S.online) return; for (const q of QUEUE) RD.driven({ device: "phone", ...q }); QUEUE = []; };
const startRoad = (): { ok: boolean; why?: string } => RD.join({ vehicle: PLATE, driver: "me", cls: "car", reader: "phone", device: "phone", yes: true });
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
  PL.park({ site: park, code: "41", spot: "B4", before: ["1", "2", "3", "4"] }, "v1");
  SEQ = 0; QUEUE = []; RD = new LiveRoadCharge(ROADS, { classes: { car: 0 }, per_km: { car: 12 } }, who, now);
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
const look = (): GpLook => ({ map: true, t, esc, icon: (id) => icon(id), money: (n) => C.money(n), clock: (s) => C.clock(s * 1000), date: (s) => C.date(s * 1000), online: S.online, home: HOME, area: AREA, siteName: (id) => SITES[id] ?? "",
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
  onMap(el); el.scrollTop = top; wireNotices(el);
  const car = M.car(), open = M.trips().some((p) => M.dispute(p.id)?.state === "open") || !!roadAsked(), joined = RD.vehicles.some((v) => v.id === PLATE && v.stopped === null), tl = $("#till"); applyRoot(tl, W);
  const b = (a: string, k: string, off: boolean): string => `<button type="button" data-act="site:${a}"${off ? " disabled" : ""}>${esc(t(k))}</button>`;
  tl.innerHTML = `<h3>${esc(t("ga_p_play"))}</h3><div class="tbtns">${b("car", "ga_p_pl_car", car?.state !== "asked")}${b("permit", "ga_p_pl_permit", !PL.permits.some((p) => p.id === OTHER && p.state !== "ended"))}${b("drive", "ga_o_pl_drive", !joined)}${b("weak", "ga_o_pl_weak", !joined)}${b("back", "ga_p_pl_back", !open)}${b("keep", "ga_p_pl_keep", !open)}</div>`;
  pageWaiting(WAIT, S, el, t, draw);
}
function act(a: string): void {
  if (a.startsWith("site:")) { F.good = ""; F.msg = ""; }
  if (a.startsWith("gp:")) { const id = gpAct(a, M, F, look(), PLATE); if (id) PAY = { id, at: Date.now() }; }
  else if (a === "site:car") { const c = G.codeOf("VALET41"), v = PL.valet.find((x) => x.code === c && x.state === "asked"); if (v) PL.brought(v.id, ["1", "2", "3", "4"], "v1"); }
  else if (a === "site:permit") PL.stop(OTHER, "m1");
  else if (a === "site:drive" || a === "site:weak") { const n = SEQ % ROADS.length; SHIFT += 1200; drive(ROADS[n]!.id, now() - 60, a === "site:drive"); F.tab = "road"; }
  else if ((a === "site:back" || a === "site:keep") && roadAsked()) { const l = roadAsked()!; RD.settle(l.id, a === "site:back", `${ROADS.find((x) => x.id === l.stretch)!.name}, ${C.clock(l.t * 1000)}`, "m1"); }
  else if (a === "site:back" || a === "site:keep") { const d = G.disputes.find((x) => x.state === "open"); if (d) G.settle(d.id, a === "site:back", t("ga_l_out", { time: C.clock(G.passed.find((p) => p.id === d.passed)!.t * 1000) }), "m1"); }
  draw(); if (/^gp:(invite|show)/.test(a)) document.querySelector(".gp-qr")?.scrollIntoView({ block: "nearest" });
}
/** The provider's answer, a moment later (a sample answer here): only that pays, adds money or makes a permit. */
function provider(): boolean {
  if (!PAY || !S.online || Date.now() - PAY.at < 1800) return false;
  const ok = !S.fail, id = PAY.id; PAY = null; F.way = "";
  if (id === "permit") { const p = M.permit(AREA); if (ok && p) PL.take(p.id, 3000, "m1"); } else G.answered(id, ok);
  if (ok) Object.assign(F, { pay: "", adding: false, text: "" }); else F.msg = "ga_k_failed";
  return true;
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "fail", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + deviceChoiceHtml(DM, t) + hardwareNoneHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["passes", "gate_opened", "visitor", "no_name", "top_up", "how_to_pay", "paying", "failed", "permit_line", "permit_free", "my_car", "place_kept", "paid", "car_coming", "car_ready", "no_car", "road_ask", "road_no", "road_on", "road_sure", "road_not", "road_wrong", "road_sent", "road_back", "road_stopped", "road_offline", "my_trips", "wrong", "sent", "given_back", "stays", "offline"], (k) => {
    S.online = true; S.fail = false; seed(); const go = (tab: GpTab): void => act(`gp:tab:${tab}`), acc = M.accounts().find((a) => a.kind === "prepaid")!.id, charge = M.trips().find((p) => p.price > 0)!.id;
    if (k === "gate_opened") act("gp:gate"); if (k === "visitor") { F.name = "Esi Owusu"; act("gp:invite"); } if (k === "no_name") act("gp:invite");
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
    if (k === "offline") S.online = false; $("#screen").scrollTop = 0; draw(); if (k === "visitor") document.querySelector(".gp-qr")?.scrollIntoView({ block: "nearest" });
  });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement, k = /^gp:(name|spot|text)$/.exec(el.dataset["in"] ?? "")?.[1] as "name" | "spot" | "text" | undefined; if (k) F[k] = plain(el.value).slice(0, 200); });
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  $("#panel").addEventListener("change", (e) => {
    const el = e.target as HTMLInputElement & HTMLSelectElement; if (DEV.change(el)) return;
    const was = S.country; if (panelChange(el, S, DATA)) panel(); if (S.country !== was) seed(); draw();
  });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (provider()) draw(); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 380);
  $("#panel").addEventListener("change", () => fitToWidth($("#rig"), S.turn === "sideways" ? 700 : Number($("#rig").dataset["width"]) || 380));
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);

/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
