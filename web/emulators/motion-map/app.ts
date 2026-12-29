/** LynkMotion map (build section 7B; LOCATION UPDATE, master blueprint section 91, emulator motion.map). A person signs in with
 *  their own PIN and sees where the vehicles and the workers on shift are: the owner and a manager see them all, a driver only the
 *  vehicle they have and their own phone (the real rule, ts/src/location.ts locMaySee). A worker off shift or without consent has
 *  no position at all (locMayStore). Every look at one unit's position is written down. A trip can be replayed; a time without
 *  positions is shown as a gap, never filled in, and a rough position is marked and never moves a trip or a zone (locJoin,
 *  locTrips, locZoneMoves). The map is LynkMap's (ts/src/fleetmap.ts) with sample streets. No position is ever in an event.
 *  Sample data only. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { FleetMap, fmEdge } from "../../../ts/src/fleetmap.js";
import type { FmMark, FmShow, FmZone } from "../../../ts/src/fleetmap.js";
import { mpNews } from "../../../ts/src/mapnet.js";
import type { MpReportKind } from "../../../ts/src/mapnet.js";
import type { MtNews } from "../../../ts/src/maptools.js";
import { MotionRoads, mrStreets } from "../../../ts/src/motionroads.js";
import { MOTION_STREETS } from "../../../ts/src/motionstreets.generated.js";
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
import { locDistanceM, locJoin, locMaySee, locMayStore, locSilence, locTrips, locZoneMoves } from "../../../ts/src/location.js";
import { fwArea, fwVisits } from "../../../ts/src/fleetwork.js";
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
interface Unit { id: string; n: number; what: "van" | "truck" | "tractor" | "phone"; name: string; of: string; consent: boolean; on_shift: boolean; every: number }
const UNITS: Unit[] = [
  { id: "u1", n: 1, what: "van", name: "", of: "d1", consent: true, on_shift: true, every: 30 },
  { id: "u2", n: 2, what: "truck", name: "", of: "d3", consent: true, on_shift: true, every: 30 },
  { id: "u3", n: 3, what: "van", name: "", of: "", consent: true, on_shift: true, every: 30 },
  { id: "u6", n: 6, what: "tractor", name: "", of: "", consent: true, on_shift: true, every: 30 },
  { id: "p2", n: 4, what: "phone", name: "Aline", of: "d2", consent: true, on_shift: true, every: 30 },
  { id: "p3", n: 5, what: "phone", name: "Paul", of: "d3", consent: true, on_shift: false, every: 30 },
];
const KEEP_S = 30 * 86_400;
/** Sample streets of a city centre (ts/src/motionstreets.generated.ts), opened once. Every sample trip is driven along them. */
const AREA = mrStreets(MOTION_STREETS, "2026-12-24"), ROADS = new MotionRoads(AREA.net, "car");
const DEPOT: LocPlace = [-1_293_000, 36_812_000];
/** A sample field of 300 by 60 metres and the width of the tool that works it. */
const TOOL_CM = 600, FIELD: LocPlace[] = [[-1_300_000, 36_818_000], [-1_300_000, 36_820_698], [-1_300_540, 36_820_698], [-1_300_540, 36_818_000]];
const ZONES: { id: "depot" | "area" | "field"; sign: string; zone: FmZone; stay: number | null }[] = [
  { id: "depot", sign: "A", zone: { shape: "circle", lat: DEPOT[0], lon: DEPOT[1], radius_m: 280 }, stay: null },
  { id: "area", sign: "B", zone: { shape: "polygon", points: [[-1_284_000, 36_822_000], [-1_273_000, 36_823_000], [-1_272_000, 36_836_000], [-1_283_000, 36_835_000]] }, stay: 900 },
  { id: "field", sign: "C", zone: { shape: "polygon", points: FIELD }, stay: null },
];
const now = (): number => Math.floor(Date.now() / 1000);
let KEPT: Record<string, LocKept[]> = {};
/** A piece of a sample trip: drive to a place, or stand for some seconds. quiet: it drove, but no position ever came in. */
interface Leg { to?: LocPlace; s?: number; quiet?: boolean }
/** Positions along the streets, one every thirty seconds, the last of them `ago` seconds back. rough: this one was not exact. */
function along(device: string, from: LocPlace, legs: readonly Leg[], ago = 0, rough = -1): LocFix[] {
  const every = 30, out: LocFix[] = []; let a = from, t = 0, seq = 0;
  for (const leg of legs) {
    const line = leg.to ? ROADS.line(a, leg.to) ?? [a, leg.to] : [a], far = [0]; for (let i = 1; i < line.length; i++) far.push(far[i - 1]! + locDistanceM(line[i - 1]!, line[i]!));
    const all = far[far.length - 1]!, n = Math.max(1, Math.ceil((leg.s ?? all / 7) / every)), speed = Math.floor((all * 1000) / (n * every));
    for (let i = 0; i < n; i++, t += every) {
      seq++; if (leg.quiet) continue;
      const m = (all * i) / n, k = Math.max(1, far.findIndex((x) => x > m)), p = line[k - 1]!, q = line[k] ?? p, part = q === p ? 0 : (m - far[k - 1]!) / Math.max(1, far[k]! - far[k - 1]!);
      out.push({ device, seq, t, lat: p[0] + Math.round((q[0] - p[0]) * part), lon: p[1] + Math.round((q[1] - p[1]) * part), acc_m: seq === rough ? 450 : 10, speed_mms: speed });
    }
    a = leg.to ?? a;
  }
  const start = now() - ago - t; return out.map((x) => ({ ...x, t: x.t + start }));
}
/** The tractor goes up and down the field, 75 metres in each thirty seconds: eight lanes of ten, and the first one again. */
function lanes(): LocFix[] {
  const out: LocFix[] = [], at: LocPlace[] = [0, 1, 2, 3, 4, 5, 6, 7, 0].flatMap((lane, i) => { const lat = FIELD[0]![0] - 27 - lane * 54, row = [0, 1, 2, 3, 4].map((k): LocPlace => [lat, FIELD[0]![1] + Math.round((k * 2698) / 4)]); return i % 2 ? row.reverse() : row; });
  const start = now() - (at.length - 1) * 30; at.forEach((x, i) => out.push({ device: "u6", seq: i + 1, t: start + i * 30, lat: x[0], lon: x[1], acc_m: 5, speed_mms: 2500 })); return out;
}
function seed(): void {
  const join = (f: LocFix[]): LocKept[] => locJoin(f, "vehicle", now(), KEEP_S).kept;
  const E: LocPlace = [-1_281_000, 36_825_000], F: LocPlace = [-1_276_000, 36_831_000], G: LocPlace = [-1_296_000, 36_829_000];
  KEPT = {
    // out to the delivery area, a stop there, back to the depot, an hour's rest, and out again now
    u1: join(along("u1", DEPOT, [{ to: E }, { to: F }, { s: 1200 }, { to: G }, { to: DEPOT }, { s: 4500 }, { to: [-1_288_000, 36_822_000] }, { to: [-1_283_000, 36_827_000] }], 0, 7)),
    // no positions for thirteen minutes on the way: shown as a gap
    u2: join(along("u2", DEPOT, [{ to: [-1_299_000, 36_822_000] }, { to: [-1_291_000, 36_834_000], s: 780, quiet: true }, { to: [-1_277_000, 36_812_000] }, { s: 4800 }])),
    u3: join(along("u3", DEPOT, [{ to: [-1_272_000, 36_808_000] }, { s: 1980 }], 2820)),
    p2: join(along("p2", [-1_298_000, 36_836_000], [{ to: [-1_286_000, 36_838_000] }])),
    u6: join(lanes()),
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
const nameOf = (u: Unit): string => (u.what === "van" ? t("mmp_van", { n: num(u.n) }) : u.what === "truck" ? t("mmp_truck", { n: num(u.n) }) : u.what === "tractor" ? t("mmp_tractor", { n: num(u.n) }) : t("mmp_phone", { name: u.name }));
type Doing = "moving" | "still" | "silent" | "off_shift";
function doing(u: Unit): { is: Doing; says: string } {
  const all = good(u), last = all[all.length - 1];
  if (!last) return { is: "off_shift", says: t("mmp_off_shift") };
  if (locSilence(last.t, u.every, now()) !== "reporting") return { is: "silent", says: t("mmp_silent", { time: clock(last.t) }) };
  if ((last.speed_mms ?? 0) > 0) return { is: "moving", says: t("mmp_moving", { n: pace(last.speed_mms ?? 0) }) };
  const went = trips(u).slice(-1)[0]?.end ?? all[0]!.t;
  return { is: "still", says: t("mmp_parked", { time: clock(went) }) };
}

// ---- the map: LynkMap's one map part, with the units, the zones and the way they went
interface Mark { u: Unit; at: LocKept; is: Doing }
const MAP = new FleetMap({ t: (k, v) => t(k, v), all: () => t("mmp_all"), dark: () => S.dark, locale: () => C.locale(), home: () => ({ country: C.pack().sample ? "" : C.pack().code, zone: C.pack().tz }) });
const SLOT = `<div data-map></div>`;
/** Each person's own saved views of the map: a name and where the map was, never a vehicle or a person. */
let VIEWS: { who: string; name: string; at: LocPlace; zoom: number }[] = [], VNAME = "", VBAD = "";
function views(): string {
  const l = VIEWS.map((v, i) => ({ ...v, i })).filter((v) => v.who === me()).sort((a, b) => a.name.localeCompare(b.name, C.locale()));
  return `<section class="card" aria-labelledby="c_v"><h3 id="c_v">${esc(t("mmp_views"))}</h3><p class="sub">${esc(t("mmp_view_rule"))}</p>${l.map((v) => `<div class="row"><button class="secondary" data-act="vgo:${v.i}"><span dir="auto">${esc(v.name)}</span></button><button class="link" data-act="vdrop:${v.i}" aria-label="${esc(`${t("mmp_view_drop")}: ${v.name}`)}">${esc(t("mmp_view_drop"))}</button></div>`).join("")}${VBAD ? noticeHtml(t, { level: "error", text: VBAD, field: "vName", how: t("fd_type_again") }) : ""}<label class="field" for="vName"><span>${esc(t("mmp_view_name"))}</span><input id="vName" data-field="vname" maxlength="60" value="${esc(VNAME)}" placeholder="${esc(t("mmp_view_eg"))}" autocomplete="off"></label><div class="acts"><button class="secondary" data-act="vsave" data-saves>${esc(t("mmp_view_save"))}</button></div></section>`;
}
/** What the map shows now. A trip is a solid line only where positions came in one after another; a gap is dashed. */
function onMap(): FmShow {
  const u = S.view === "unit" ? unit() : undefined, trip = u ? [...trips(u)].reverse()[S.trip] : undefined, path = u && trip ? tripPath(u, trip) : [];
  const ok = path.filter((p) => p.state === "ok"), pt = (x: LocKept): LocPlace => [x.lat, x.lon], paths: { pts: LocPlace[]; gap?: boolean }[] = [];
  ok.forEach((p, i) => { const b = ok[i - 1]; if (b && !isGap(b, p)) paths[paths.length - 1]!.pts.push(pt(p)); else { if (b) paths.push({ pts: [pt(b), pt(p)], gap: true }); paths.push({ pts: [pt(p)] }); } });
  const p = path[Math.min(S.at, path.length - 1)], list: Mark[] = u && p ? [{ u, at: p, is: (p.speed_mms ?? 0) > 0 ? "moving" : "still" }] : marksOf(u ? [u] : shown());
  const label = u && p ? `${nameOf(u)}. ${clock(p.t)} · ${pace(p.speed_mms ?? 0)}` : S.view === "zones" ? `${t("mmp_z_depot")}. ${t("mmp_z_area")}. ${t("mmp_z_field")}` : list.map((m) => `${nameOf(m.u)}: ${doing(m.u).says}`).join(". ") || t("mmp_none");
  const letter = (z: FmZone): LocPlace => (z.shape === "circle" ? [z.lat, z.lon] : z.points[1]!);
  return { key: `${S.view}/${S.open}/${S.trip}/${GATE.limited}`, label, paths, zones: ZONES.map((z) => z.zone), zone_layers: ZONES.map(() => "zones"), offer: { layers: [{ id: "zones", name: t("mmp_zones") }], news: roadNews() },
    marks: [...ZONES.map((z): FmMark => ({ id: `z${z.id}`, at: letter(z.zone), text: z.sign, look: "word", layer: "zones" })), ...path.filter((x) => x.state !== "ok").map((x): FmMark => ({ id: `r${x.seq}`, at: pt(x), text: "", look: "rough" })),
      ...list.map((m): FmMark => ({ id: m.u.id, at: pt(m.at), text: num(m.u.n), look: m.is === "off_shift" ? "silent" : m.is }))],
    fit: path.length ? path.map(pt) : [...list.map((m) => pt(m.at)), ...ZONES.flatMap((z) => fmEdge(z.zone))] };
}
/** Sample road news by LynkMap's own rule (mpNews): one person warns, two people or a checker confirm, and each fades by itself. */
const SAID: { road: string; at: LocPlace; kind: MpReportKind; by: string; ago: number }[] = [
  { road: "a", at: [-1_290_000, 36_818_000], kind: "flood", by: "r1", ago: 2400 }, { road: "b", at: [-1_279_000, 36_828_000], kind: "closed", by: "r2", ago: 5400 }, { road: "b", at: [-1_279_000, 36_828_000], kind: "closed", by: "r3", ago: 3600 }];
const roadNews = (): MtNews[] => mpNews(SAID.map((x) => ({ road: x.road, kind: x.kind, t: now() - x.ago, by: x.by })), now()).map((n) => ({ at: SAID.find((x) => x.road === n.road)!.at, kind: n.kind, t: n.t, sure: n.state === "stands" }));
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
  const list = shown();
  return `<h2>${esc(t("mmp_map"))}</h2>${offline()}${SLOT}${streets()}
    <section class="card" aria-labelledby="c_u"><h3 id="c_u">${esc(t("mmp_units"))}</h3>${list.length ? `<ul data-order="fixed" data-why="numbered">${list.map((u) => `<li><button class="jb ub" data-act="open:${u.id}"><span class="num" aria-hidden="true">${esc(num(u.n))}</span><div><strong>${esc(nameOf(u))}</strong><span>${esc(doing(u).says)}</span></div></button></li>`).join("")}</ul>` : `<p class="sub">${esc(t("mmp_none"))}</p>`}</section>
    <div class="acts"><button class="secondary" data-act="view:zones">${esc(t("mmp_zones"))}</button></div>${GATE.limited ? "" : views()}`;
}
const tripPath = (u: Unit, trip: LocTrip): LocKept[] => fixes(u).filter((x) => x.t >= trip.start && x.t <= trip.end);
/** The replay's map and its line; redrawn alone while the slider moves, so the slider is never pulled out of the hand. */
function replayPart(u: Unit, trip: LocTrip): string {
  const path = tripPath(u, trip), i = Math.min(S.at, path.length - 1), p = path[i]!;
  const before = path.slice(0, i).filter((q) => q.state === "ok").slice(-1)[0], gap = before && isGap(before, p) ? Math.round((p.t - before.t) / 60) : 0;
  const line = `${clock(p.t)} · ${pace(p.speed_mms ?? 0)}`;
  return `<p aria-live="polite"><strong>${esc(line)}</strong>${p.state === "ok" ? "" : ` <span class="tag">${esc(t("mmp_rough"))}</span>`}</p>${gap ? noticeHtml(t, { level: "info", text: t("mmp_gap", { n: num(gap) }) }) : ""}`;
}
function detail(u: Unit): string {
  const d = doing(u), all = [...trips(u)].reverse(), trip = all[S.trip];
  const title = `${backLink()}<h2>${esc(nameOf(u))}</h2><p>${esc(d.says)}</p>`;
  if (d.is === "off_shift") return title;
  const top = trip ? `<section class="card" aria-label="${esc(t("mmp_replay"))}">${SLOT}<div id="replay">${replayPart(u, trip)}</div>
      <input type="range" data-field="at" min="0" max="${tripPath(u, trip).length - 1}" value="${S.at}" aria-label="${esc(t("mmp_replay"))}">
      <div class="acts"><button class="secondary" data-act="step:-1">${esc(t("mmp_earlier"))}</button><button class="secondary" data-act="step:1">${esc(t("mmp_later"))}</button></div></section>` : SLOT;
  const list = `<section class="card" aria-labelledby="c_t"><h3 id="c_t">${esc(t("mmp_trips"))}</h3>${all.length ? all.map((x, i) => `<div class="row"><div><strong>${esc(x.open ? `${clock(x.start)} · ${t("mmp_now")}` : t("mmp_trip", { a: clock(x.start), b: clock(x.end) }))}</strong><span class="sub">${esc(km(x.distance_m))} · ${esc(t("mmp_stops", { n: num(x.stops) }))}</span></div><button class="secondary" data-act="trip:${i}" aria-pressed="${S.trip === i}">${esc(t("mmp_replay"))}</button></div>`).join("") : `<p class="sub">${esc(t("mmp_none"))}</p>`}</section>`;
  const looks = LOOKS.filter((l) => l.unit === u.id).slice(-5).reverse();
  const who = `<section class="card" aria-labelledby="c_l"><h3 id="c_l">${esc(t("mmp_looked"))}</h3><p class="sub">${esc(t("mmp_looked_rule"))}</p>${looks.map((l) => `<div class="row"><div><strong>${esc(l.who)}</strong><span class="sub">${esc(clock(l.t))}</span></div></div>`).join("")}</section>`;
  return `${title}${offline()}${top}${streets()}<div class="cards">${list}${who}</div>`;
}
const span = (s: number): string => new Intl.NumberFormat(C.locale(), { style: "unit", unit: "minute" }).format(Math.round(s / 60));
const ha = (m2: number): string => new Intl.NumberFormat(C.locale(), { style: "unit", unit: "hectare", maximumFractionDigits: 2 }).format(m2 / 10_000);
/** How often and how long vehicles were there: totals only, and never a person's phone (ts/src/fleetwork.ts fwVisits). */
function visits(z: LocZone): string {
  const own = shown().filter((u) => subject(u) === "asset"); if (!own.length) return "";
  const v = fwVisits(own.map(fixes), [{ place: "z", zone: z }])[0]!; return v.visits ? `<p><strong>${esc(t("mmp_visits", { n: num(v.visits) }))}</strong> <span class="sub">${esc(t("mmp_visits_time", { all: span(v.total_s), long: span(v.longest_s) }))}</span></p>` : "";
}
/** What was worked of the field, from where the tractor was and how wide its tool works (fwArea): an estimate. */
function field(): string {
  const u = shown().find((x) => x.what === "tractor"), a = u ? fwArea(fixes(u), FIELD, TOOL_CM) : null; if (!a || "why" in a) return "";
  return `<p><strong>${esc(t("mmp_f_worked", { a: ha(a.worked_m2), b: ha(a.field_m2) }))}</strong></p><div class="row"><span>${esc(t("mmp_f_left", { a: ha(a.left_m2) }))}</span></div><div class="row"><span>${esc(t("mmp_f_twice", { a: ha(a.twice_m2) }))}</span></div><p class="sub">${esc(t("mmp_f_rule", { w: num(TOOL_CM / 100) }))}</p>`;
}
function zones(): string {
  const cards = ZONES.map((z) => {
    const moves = shown().flatMap((u) => locZoneMoves(fixes(u), z.zone, z.stay).map((m) => ({ u, m }))).sort((a, b) => b.m.t - a.m.t).slice(0, 6);
    return `<section class="card" aria-labelledby="c_${z.id}"><h3 id="c_${z.id}">${z.sign} · ${esc(t(z.id === "depot" ? "mmp_z_depot" : z.id === "area" ? "mmp_z_area" : "mmp_z_field"))}</h3>${z.id === "field" ? field() : visits(z.zone)}${z.id === "field" && shown().some((u) => u.what === "tractor") ? "" : moves.length ? moves.map(({ u, m }) => `<div class="row"><span>${esc(t(m.what === "entered" ? "mmp_entered" : m.what === "left" ? "mmp_left" : "mmp_stayed", { name: nameOf(u), time: clock(m.t) }))}</span></div>`).join("") : `<p class="sub">${esc(t("mmp_none"))}</p>`}</section>`;
  }).join("");
  return `${backLink()}<h2>${esc(t("mmp_zones"))}</h2>${offline()}${SLOT}<div class="cards">${cards}</div>`;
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
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${S.view === "zones" ? zones() : S.view === "unit" && u ? detail(u) : map()}</div>${DSH.overlay()}`; MAP.show(el.querySelector<HTMLElement>("[data-map]"), onMap()); }
  $("#mark").innerHTML = DATA.brand.body;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function act(a: string): void {
  if (GATE.act(a)) return;
  const [k = "", v = ""] = a.split(":"); const u = unit();
  if (k === "view") { S.view = v === "zones" ? "zones" : "map"; S.open = ""; S.trip = -1; }
  else if (k === "open") { const x = shown().find((y) => y.id === v); S.open = x ? v : ""; S.view = x ? "unit" : "map"; S.trip = -1; S.at = 0; }
  else if (k === "vgo") { const x = VIEWS[Number(v)]; if (x?.who === me()) MAP.look_at(x); return; }
  else if (k === "vdrop") VIEWS = VIEWS.filter((x, i) => i !== Number(v) || x.who !== me());
  else if (k === "vsave" && !GATE.limited) { const name = VNAME.trim(); if (!name || VIEWS.some((x) => x.who === me() && x.name.toLowerCase() === name.toLowerCase())) VBAD = t("mmp_view_why"); else { VIEWS.push({ who: me(), name, ...MAP.where() }); VNAME = ""; VBAD = ""; } }
  else if (k === "back") { back(); return; }
  else if (k === "trip" && u) { S.trip = Number(v); S.at = 0; }
  else if (k === "step" && u) { const trip = [...trips(u)].reverse()[S.trip]; if (trip) S.at = Math.min(tripPath(u, trip).length - 1, Math.max(0, S.at + Number(v))); }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "map", "van", "replay", "rough", "gap", "silent", "off_shift", "zones", "views"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); S.view = "map"; S.open = ""; S.trip = -1; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); S.view = "map"; S.open = ""; S.trip = -1; S.at = 0;
      if (k === "zones") S.view = "zones"; VIEWS = []; VNAME = ""; VBAD = "";
      if (k === "views") { VIEWS = [{ who: me(), name: t("mmp_view_eg"), at: [-1_286_000, 36_820_000], zoom: 15 }]; VNAME = t("mmp_view_eg"); VBAD = t("mmp_view_why"); }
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
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; if (el.dataset["field"] === "vname") { VNAME = plain(el.value).slice(0, 60); return; } const u = unit(), trip = u ? [...trips(u)].reverse()[S.trip] : undefined, part = document.getElementById("replay");
    if (el.dataset["field"] === "at" && u && trip && part) { S.at = Number(el.value); part.innerHTML = replayPart(u, trip); wireNotices(part); MAP.show(document.querySelector("#screen [data-map]"), onMap()); } });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (GATE.tick()) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
