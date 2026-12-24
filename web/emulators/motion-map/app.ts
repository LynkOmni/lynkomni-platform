/** LynkMotion map (build section 7B; LOCATION UPDATE, master blueprint section 91, emulator motion.map). A person signs in with
 *  their own PIN and sees where the vehicles and the workers on shift are: the owner and a manager see them all, a driver only the
 *  vehicle they have and their own phone (the real rule, ts/src/location.ts locMaySee). A worker off shift or without consent has
 *  no position at all (locMayStore). Every look at one unit's position is written down. A trip can be replayed; a time without
 *  positions is shown as a gap, never filled in, and a rough position is marked and never moves a trip or a zone (locJoin,
 *  locTrips, locZoneMoves). There is no street map: the map is drawn to scale from the positions. No position is ever in an event.
 *  Sample data only. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { designedState, panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { locDistanceM, locJoin, locMaySee, locMayStore, locSilence, locTrips, locZoneMoves } from "../../../ts/src/location.js";
import { LOCATION } from "../../../ts/src/location.generated.js";
import type { LocFix, LocKept, LocPlace, LocTrip, LocZone } from "../../../ts/src/location.js";

declare const DATA: Build & { brand: { body: string } };
type View = "map" | "unit" | "zones";
const S: PanelState & { view: View; open: string; trip: number; at: number; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "map", open: "", trip: -1, at: 0, ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so what they see and every look is theirs.
 *  8642 is the manager's sample duress PIN: the map looks the same but shows nobody and nothing, while the alert leaves silently.
 *  Samples only: a real device keeps a slow salted hash in its encrypted database. */
const STAFF = new StaffLock([
  { person: "m1", name: "Eric", role: "manager", pin: "2580", duress: "8642" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
  { person: "d1", name: "Jean", role: "rider", pin: "1357" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "motion-map", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- sample units and positions, read only through the real rules. Micro-degrees, whole seconds, millimetres a second.
interface Unit { id: string; n: number; what: "van" | "truck" | "phone"; name: string; of: string; consent: boolean; on_shift: boolean; every: number }
const UNITS: Unit[] = [
  { id: "u1", n: 1, what: "van", name: "", of: "d1", consent: true, on_shift: true, every: 30 },
  { id: "u2", n: 2, what: "truck", name: "", of: "d3", consent: true, on_shift: true, every: 30 },
  { id: "u3", n: 3, what: "van", name: "", of: "", consent: true, on_shift: true, every: 30 },
  { id: "p2", n: 4, what: "phone", name: "Aline", of: "d2", consent: true, on_shift: true, every: 30 },
  { id: "p3", n: 5, what: "phone", name: "Paul", of: "d3", consent: true, on_shift: false, every: 30 },
];
const KEEP_S = 30 * 86_400;
const DEPOT: LocPlace = [20_000, 20_000];
const ZONES: { id: "depot" | "area"; sign: string; zone: LocZone; stay: number | null }[] = [
  { id: "depot", sign: "A", zone: { shape: "circle", lat: DEPOT[0], lon: DEPOT[1], radius_m: 700 }, stay: null },
  { id: "area", sign: "B", zone: { shape: "polygon", points: [[48_000, 70_000], [82_000, 78_000], [78_000, 122_000], [44_000, 112_000]] }, stay: 900 },
];
const now = (): number => Math.floor(Date.now() / 1000);
let KEPT: Record<string, LocKept[]> = {};
/** Positions along straight legs, one every `every` seconds; a leg may hold still, and the times in `gap` were never received. */
function along(device: string, t0: number, legs: readonly { to: LocPlace; s: number }[], from: LocPlace, every: number, gap: readonly [number, number] | null = null, rough = -1): LocFix[] {
  const out: LocFix[] = []; let a = from, t = t0, seq = 0;
  for (const leg of legs) {
    const n = Math.max(1, Math.floor(leg.s / every)), speed = Math.floor((locDistanceM(a, leg.to) * 1000) / leg.s);
    for (let i = 0; i < n; i++, t += every) {
      seq++;
      if (gap && t - t0 >= gap[0] && t - t0 < gap[1]) continue;
      out.push({ device, seq, t, lat: a[0] + Math.round(((leg.to[0] - a[0]) * i) / n), lon: a[1] + Math.round(((leg.to[1] - a[1]) * i) / n), acc_m: seq === rough ? 450 : 10, speed_mms: speed });
    }
    a = leg.to;
  }
  return out;
}
function seed(): void {
  const t0 = now(), join = (f: LocFix[]): LocKept[] => locJoin(f, "vehicle", t0, KEEP_S).kept;
  const E: LocPlace = [60_000, 60_000], F: LocPlace = [62_000, 96_000], G: LocPlace = [28_000, 104_000];
  KEPT = {
    // out to the delivery area, a stop there, back to the depot, an hour's rest, and out again now
    u1: join(along("u1", t0 - 9000, [{ to: E, s: 600 }, { to: F, s: 360 }, { to: F, s: 1200 }, { to: G, s: 480 }, { to: DEPOT, s: 960 }, { to: DEPOT, s: 4500 }, { to: [30_000, 62_000], s: 480 }, { to: [56_000, 84_000], s: 420 }], DEPOT, 30, null, 14)),
    // no positions for twelve minutes on the way: shown as a gap
    u2: join(along("u2", t0 - 7200, [{ to: [18_000, 90_000], s: 900 }, { to: [66_000, 40_000], s: 1500 }, { to: [66_000, 40_000], s: 4800 }], DEPOT, 30, [960, 1740])),
    u3: join(along("u3", t0 - 6000, [{ to: [88_000, 46_000], s: 1200 }, { to: [88_000, 46_000], s: 1980 }], DEPOT, 30)),
    p2: join(along("p2", t0 - 2400, [{ to: [70_000, 104_000], s: 2400 }], [58_000, 100_000], 30)),
    p3: [],                                             // off shift: nothing is kept, so there is nothing to show
  };
}

// ---- who may see what (the real rule), and every look written down
const LOOKS: { unit: string; who: string; t: number }[] = [];
const me = (): string => GATE.me()?.person ?? "";
const subject = (u: Unit): "asset" | "worker" => (u.what === "phone" ? "worker" : "asset");
const viewer = (u: Unit): string => (GATE.role() === "owner" ? "owner" : GATE.role() === "manager" ? "manager" : u.of !== me() ? "" : u.what === "phone" ? "self" : "assigned_driver");
const seen = (u: Unit): boolean => !GATE.limited && locMaySee(viewer(u), subject(u)) === "position";
const stored = (u: Unit): boolean => locMayStore(subject(u), { owned: true, consent: u.consent, on_shift: u.on_shift }) === "yes";
const shown = (): Unit[] => UNITS.filter(seen);
const unit = (): Unit | undefined => shown().find((u) => u.id === S.open);
const fixes = (u: Unit): LocKept[] => (stored(u) ? KEPT[u.id] ?? [] : []);
const good = (u: Unit): LocKept[] => fixes(u).filter((x) => x.state === "ok");
const trips = (u: Unit): LocTrip[] => locTrips(fixes(u), "vehicle");
/** Every position drawn on the screen is a look, the whole map included; the same person looking on counts once a minute. */
function look(list: readonly Unit[]): void {
  const who = STAFF.staff.find((p) => p.person === me())?.name ?? "", at = now();
  for (const u of list) if (good(u).length && !LOOKS.some((l) => l.unit === u.id && l.who === who && at - l.t < 60)) LOOKS.push({ unit: u.id, who, t: at });
}

// ---- words and figures
const num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n);
const unitOf = (n: number, what: "kilometer" | "kilometer-per-hour", digits = 0): string => new Intl.NumberFormat(C.locale(), { style: "unit", unit: what, maximumFractionDigits: digits }).format(n);
const km = (metres: number): string => unitOf(Math.round(metres / 100) / 10, "kilometer", 1);
const pace = (mms: number): string => unitOf(Math.round((mms * 36) / 10_000), "kilometer-per-hour");
const clock = (s: number): string => C.clock(s * 1000);
const nameOf = (u: Unit): string => (u.what === "van" ? t("mmp_van", { n: num(u.n) }) : u.what === "truck" ? t("mmp_truck", { n: num(u.n) }) : t("mmp_phone", { name: u.name }));
type Doing = "moving" | "still" | "silent" | "off_shift";
function doing(u: Unit): { is: Doing; says: string } {
  const all = good(u), last = all[all.length - 1];
  if (!last) return { is: "off_shift", says: t("mmp_off_shift") };
  if (locSilence(last.t, u.every, now()) !== "reporting") return { is: "silent", says: t("mmp_silent", { time: clock(last.t) }) };
  if ((last.speed_mms ?? 0) > 0) return { is: "moving", says: t("mmp_moving", { n: pace(last.speed_mms ?? 0) }) };
  const went = trips(u).slice(-1)[0]?.end ?? all[0]!.t;
  return { is: "still", says: t("mmp_parked", { time: clock(went) }) };
}

// ---- the map: positions and zones to scale, on a plain grid
const MW = 640, MH = 380, FOOT = 36;                          // the scale has its own strip under the map, so no route covers it
interface Mark { u: Unit; at: LocKept; is: Doing }
/** `path`: the positions of one trip. Two of them further apart in time than a gap are joined by a dashed line only. */
function mapSvg(marks: readonly Mark[], path: readonly LocKept[], label: string): string {
  const pts: LocPlace[] = [...marks.map((m): LocPlace => [m.at.lat, m.at.lon]), ...path.map((x): LocPlace => [x.lat, x.lon])];
  if (!path.length) for (const z of ZONES) if (z.zone.shape === "circle") pts.push([z.zone.lat - 7000, z.zone.lon - 7000], [z.zone.lat + 7000, z.zone.lon + 7000]); else pts.push(...z.zone.points);
  const la = pts.map((p) => p[0]), lo = pts.map((p) => p[1]);
  const midLa = (Math.min(...la) + Math.max(...la)) / 2, midLo = (Math.min(...lo) + Math.max(...lo)) / 2;
  const per = Math.max((Math.max(...la) - Math.min(...la)) / (MH - 110), (Math.max(...lo) - Math.min(...lo)) / (MW - 110), 20);    // micro-degrees for one unit of the drawing
  const x = (lon: number): number => Math.round((MW / 2 + (lon - midLo) / per) * 10) / 10, y = (lat: number): number => Math.round((MH / 2 - (lat - midLa) / per) * 10) / 10;
  const unitM = locDistanceM([0, 0], [0, Math.round(per * 1000)]) / 1000;                                                           // metres for one unit of the drawing
  const step = [100, 200, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000].find((m) => m / unitM >= 70) ?? 100_000, px = step / unitM;
  let grid = ""; for (let gx = px; gx < MW; gx += px) grid += `M${gx.toFixed(1)} 0V${MH}`; for (let gy = px; gy < MH; gy += px) grid += `M0 ${gy.toFixed(1)}H${MW}`;
  const zones = ZONES.map((z) => (z.zone.shape === "circle" ? `<circle class="zone" cx="${x(z.zone.lon)}" cy="${y(z.zone.lat)}" r="${(z.zone.radius_m / unitM).toFixed(1)}"/>` : `<path class="zone" d="M${z.zone.points.map((p) => `${x(p[1])} ${y(p[0])}`).join("L")}Z"/>`)).join("");
  const letters = ZONES.map((z) => { const at: LocPlace = z.zone.shape === "circle" ? [z.zone.lat, z.zone.lon] : z.zone.points[0]!; return `<text class="word" x="${x(at[1]) + 8}" y="${y(at[0]) - 8}">${z.sign}</text>`; }).join("");
  let line = "", gaps = ""; const ok = path.filter((p) => p.state === "ok");
  ok.forEach((p, i) => { const b = ok[i - 1]; if (!b) line += `M${x(p.lon)} ${y(p.lat)}`; else if (isGap(b, p)) { gaps += `M${x(b.lon)} ${y(b.lat)}L${x(p.lon)} ${y(p.lat)}`; line += `M${x(p.lon)} ${y(p.lat)}`; } else line += `L${x(p.lon)} ${y(p.lat)}`; });
  const rough = path.filter((p) => p.state !== "ok").map((p) => `<circle class="rough" cx="${x(p.lon)}" cy="${y(p.lat)}" r="8"/>`).join("");
  const units = marks.map((m) => `<g class="unit ${m.is}" transform="translate(${x(m.at.lon)} ${y(m.at.lat)})">${m.is === "still" ? `<rect x="-16" y="-16" width="32" height="32" rx="5"/>` : `<circle r="17"/>`}<text y="6">${esc(num(m.u.n))}</text></g>`).join("");
  return `<div class="map"><svg viewBox="0 0 ${MW} ${MH + FOOT}" role="img" aria-label="${esc(label)}"><path class="grid" d="${grid}"/>${zones}${gaps ? `<path class="gap" d="${gaps}"/>` : ""}${line ? `<path class="path" d="${line}"/>` : ""}${letters}${rough}${units}<rect class="foot" y="${MH}" width="${MW}" height="${FOOT}"/><path class="scale" d="M14 ${MH + 14}v8h${px.toFixed(1)}v-8"/><text class="word" x="${(px + 26).toFixed(1)}" y="${MH + 24}">${esc(km(step))}</text></svg></div>`;
}
const GAP_S = LOCATION.trips.gap_s;
const isGap = (a: LocKept, b: LocKept): boolean => b.t - a.t > GAP_S;

const PATH: Record<View, string> = { map: "/motion/map", unit: "/motion/map", zones: "/motion/zones" };
// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH[S.view] }),
  entries: (): Entry[] => [{ id: "map", kind: "action", title: t("mmp_map"), act: "view:map" }, { id: "zones", kind: "action", title: t("mmp_zones"), act: "view:zones" },
    ...shown().map((u): Entry => ({ id: u.id, kind: "action", title: nameOf(u), subtitle: doing(u).says, act: `open:${u.id}` }))],
  account: () => sampleAccount(t, GATE.role() || "manager", ["rider", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
const offline = (): string => (S.online ? "" : noticeHtml(t, { level: "info", text: t("mmp_offline") }));
const streets = (): string => `<p class="sub">${esc(t("mmp_streets"))}</p>`;
const marksOf = (list: readonly Unit[]): Mark[] => list.flatMap((u): Mark[] => { const last = good(u).slice(-1)[0]; return last ? [{ u, at: last, is: doing(u).is }] : []; });
function map(): string {
  const list = shown(), says = list.map((u) => `${nameOf(u)}: ${doing(u).says}`).join(". ");
  return `<h2>${esc(t("mmp_map"))}</h2>${offline()}${mapSvg(marksOf(list), [], says || t("mmp_none"))}${streets()}
    <section class="card" aria-labelledby="c_u"><h3 id="c_u">${esc(t("mmp_units"))}</h3>${list.length ? `<ul data-order="fixed" data-why="numbered">${list.map((u) => `<li><button class="jb ub" data-act="open:${u.id}"><span class="num" aria-hidden="true">${esc(num(u.n))}</span><div><strong>${esc(nameOf(u))}</strong><span>${esc(doing(u).says)}</span></div></button></li>`).join("")}</ul>` : `<p class="sub">${esc(t("mmp_none"))}</p>`}</section>
    <div class="acts"><button class="secondary" data-act="view:zones">${esc(t("mmp_zones"))}</button></div>`;
}
const tripPath = (u: Unit, trip: LocTrip): LocKept[] => fixes(u).filter((x) => x.t >= trip.start && x.t <= trip.end);
/** The replay's map and its line; redrawn alone while the slider moves, so the slider is never pulled out of the hand. */
function replayPart(u: Unit, trip: LocTrip): string {
  const path = tripPath(u, trip), i = Math.min(S.at, path.length - 1), p = path[i]!;
  const before = path.slice(0, i).filter((q) => q.state === "ok").slice(-1)[0], gap = before && isGap(before, p) ? Math.round((p.t - before.t) / 60) : 0;
  const line = `${clock(p.t)} · ${pace(p.speed_mms ?? 0)}`;
  return `${mapSvg([{ u, at: p, is: (p.speed_mms ?? 0) > 0 ? "moving" : "still" }], path, `${nameOf(u)}. ${line}`)}<p aria-live="polite"><strong>${esc(line)}</strong>${p.state === "ok" ? "" : ` <span class="tag">${esc(t("mmp_rough"))}</span>`}</p>${gap ? noticeHtml(t, { level: "info", text: t("mmp_gap", { n: num(gap) }) }) : ""}`;
}
function detail(u: Unit): string {
  const d = doing(u), all = [...trips(u)].reverse(), trip = all[S.trip];
  const title = `${backLink()}<h2>${esc(nameOf(u))}</h2><p>${esc(d.says)}</p>`;
  if (d.is === "off_shift") return title;
  const top = trip ? `<section class="card" aria-label="${esc(t("mmp_replay"))}"><div id="replay">${replayPart(u, trip)}</div>
      <input type="range" data-field="at" min="0" max="${tripPath(u, trip).length - 1}" value="${S.at}" aria-label="${esc(t("mmp_replay"))}">
      <div class="acts"><button class="secondary" data-act="step:-1">${esc(t("mmp_earlier"))}</button><button class="secondary" data-act="step:1">${esc(t("mmp_later"))}</button></div></section>` : mapSvg(marksOf([u]), [], `${nameOf(u)}: ${d.says}`);
  const list = `<section class="card" aria-labelledby="c_t"><h3 id="c_t">${esc(t("mmp_trips"))}</h3>${all.length ? all.map((x, i) => `<div class="row"><div><strong>${esc(x.open ? `${clock(x.start)} · ${t("mmp_now")}` : t("mmp_trip", { a: clock(x.start), b: clock(x.end) }))}</strong><span class="sub">${esc(km(x.distance_m))} · ${esc(t("mmp_stops", { n: num(x.stops) }))}</span></div><button class="secondary" data-act="trip:${i}" aria-pressed="${S.trip === i}">${esc(t("mmp_replay"))}</button></div>`).join("") : `<p class="sub">${esc(t("mmp_none"))}</p>`}</section>`;
  const looks = LOOKS.filter((l) => l.unit === u.id).slice(-5).reverse();
  const who = `<section class="card" aria-labelledby="c_l"><h3 id="c_l">${esc(t("mmp_looked"))}</h3><p class="sub">${esc(t("mmp_looked_rule"))}</p>${looks.map((l) => `<div class="row"><div><strong>${esc(l.who)}</strong><span class="sub">${esc(clock(l.t))}</span></div></div>`).join("")}</section>`;
  return `${title}${offline()}${top}${streets()}<div class="cards">${list}${who}</div>`;
}
function zones(): string {
  const cards = ZONES.map((z) => {
    const moves = shown().flatMap((u) => locZoneMoves(fixes(u), z.zone, z.stay).map((m) => ({ u, m }))).sort((a, b) => b.m.t - a.m.t).slice(0, 6);
    return `<section class="card" aria-labelledby="c_${z.id}"><h3 id="c_${z.id}">${z.sign} · ${esc(t(z.id === "depot" ? "mmp_z_depot" : "mmp_z_area"))}</h3>${moves.length ? moves.map(({ u, m }) => `<div class="row"><span>${esc(t(m.what === "entered" ? "mmp_entered" : m.what === "left" ? "mmp_left" : "mmp_stayed", { name: nameOf(u), time: clock(m.t) }))}</span></div>`).join("") : `<p class="sub">${esc(t("mmp_none"))}</p>`}</section>`;
  }).join("");
  return `${backLink()}<h2>${esc(t("mmp_zones"))}</h2>${offline()}${mapSvg(marksOf(shown()), [], `${t("mmp_z_depot")}. ${t("mmp_z_area")}`)}<div class="cards">${cards}</div>`;
}

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "motion.map", "Map", { short_side: 768, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** The map is on a tablet with a touch screen, or with keys and no touch (catalog/devices.v1.json: the tablet); the panel chooses. */
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the map, an open unit, its replay and the zones; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH[S.view], step: S.view === "unit" ? (S.trip < 0 ? "unit" : "replay") : undefined } : null),
    state: S, keys: ["view", "open", "trip"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function back(): void { if (TRAIL?.canBack()) TRAIL.back(); else { S.view = "map"; S.open = ""; S.trip = -1; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-motion")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures); const u = unit(); look(S.view === "unit" && u ? [u] : shown());
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${S.view === "zones" ? zones() : S.view === "unit" && u ? detail(u) : map()}</div>${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function act(a: string): void {
  if (GATE.act(a)) return;
  const [k = "", v = ""] = a.split(":"); const u = unit();
  if (k === "view") { S.view = v === "zones" ? "zones" : "map"; S.open = ""; S.trip = -1; }
  else if (k === "open") { const x = shown().find((y) => y.id === v); S.open = x ? v : ""; S.view = x ? "unit" : "map"; S.trip = -1; S.at = 0; }
  else if (k === "back") { back(); return; }
  else if (k === "trip" && u) { S.trip = Number(v); S.at = 0; }
  else if (k === "step" && u) { const trip = [...trips(u)].reverse()[S.trip]; if (trip) S.at = Math.min(tripPath(u, trip).length - 1, Math.max(0, S.at + Number(v))); }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "map", "van", "replay", "rough", "gap", "silent", "off_shift", "zones"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); S.view = "map"; S.open = ""; S.trip = -1; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); S.view = "map"; S.open = ""; S.trip = -1; S.at = 0;
      if (k === "zones") S.view = "zones";
      const id = { van: "u1", replay: "u1", rough: "u1", gap: "u2", silent: "u3", off_shift: "p3" }[k as string];
      if (id) act(`open:${id}`);
      const u = unit();
      if (u && (k === "replay" || k === "rough" || k === "gap")) { S.trip = trips(u).length - 1; const path = tripPath(u, trips(u)[0]!);
        S.at = k === "replay" ? 8 : k === "rough" ? Math.max(0, path.findIndex((x) => x.state !== "ok")) : Math.max(0, path.findIndex((x, i) => i > 0 && isGap(path[i - 1]!, x))); }
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const u = unit(), trip = u ? [...trips(u)].reverse()[S.trip] : undefined, part = document.getElementById("replay");
    if (el.dataset["field"] === "at" && u && trip && part) { S.at = Number(el.value); part.innerHTML = replayPart(u, trip); wireNotices(part); } });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (GATE.tick()) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
