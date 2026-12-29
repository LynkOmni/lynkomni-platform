/** LynkMotion Sea bridge (build section 7B; LOCATION UPDATE, master blueprint section 91, emulator motion.bridge). In the wheelhouse
 *  the skipper sees what stands against leaving, the voyage and its arrival time, the anchor watch, the sealed logbook and the day's
 *  report. The real engine is ts/src/sealive.ts LiveSea and it works with no connection. Man overboard is one press on every screen,
 *  the lock screen included: never refused, never behind a PIN, and only who commands says how it ended. It is advisory: it never says
 *  that it is safe to sail, never replaces radio, charts or a beacon, and LynkOmni never calls a rescue service by itself. A position
 *  is shown on board only where a rescue needs it and is never in an event. Sample data only. */
import { alertNoteHtml, alertRing, alertTagHtml } from "../../../ts/src/alertcard.js";
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, plain, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { feelFor } from "../../../ts/src/notify.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { VOYAGES } from "../../../ts/src/voyages.generated.js";
import { LiveSea } from "../../../ts/src/sealive.js";
import type { VoLogKind, VoLogLine, VoWarn } from "../../../ts/src/sealive.js";
import { LiveMotion } from "../../../ts/src/motionlive.js";
import { LiveFleetWork } from "../../../ts/src/fleetwork.js";
import type { FwGauge } from "../../../ts/src/fleetwork.js";
import type { LocKept, LocPlace } from "../../../ts/src/location.js";

declare const DATA: Build & { brand: { body: string } };
type View = "voyage" | "log" | "write" | "anchor" | "noon";
const S: PanelState & { view: View; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "voyage", ticks: 0 };
const F = { reason: "", port: "", kind: "engine" as VoLogKind, note: "", why: "", tank: "", radius: "100", fix: "", msg: "", end: "" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so every logbook line is theirs. 8642 is the sample
 *  duress PIN: the tablet looks the same but shows no voyage, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "sky", name: "Paul", role: "staff", pin: "1357", duress: "8642" },
  { person: "cal", name: "Aline", role: "staff", pin: "3690" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "motion-bridge", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engine, with a sample boat on the equator
const H = 3_600, LINE: LocPlace[] = [[0, 0], [0, 500_000]], SEA = VOYAGES;
const PEOPLE = [{ id: "sky", role: "skipper" }, { id: "cal", role: "crew" }, { id: "m1", role: "manager" }, { id: "o1", role: "owner" }];
const NAME: Record<string, string> = Object.fromEntries(STAFF.staff.map((p) => [p.person, p.name]));
let AGO = 0; const now = (): number => Math.floor(Date.now() / 1000), then = (): number => now() - AGO;
const me = (): string => GATE.me()?.person ?? "";
type Move = "sail" | "off" | "still" | "drag" | "blind";
/** Readings from on board (ts/src/fleetwork.ts): each sensor speaks in its own whole units, and the owner sets its safe range. */
const GAUGES = [["engine_heat", 60, 95, 78, 1, "°C"], ["oil", 200, 550, 380, 1, "kPa"], ["battery", 118, 148, 129, 10, "V"], ["bilge", null, 60, 15, 1, "mm"]] as const;
let SHIP = new LiveMotion(PEOPLE, then), ABOARD = new LiveFleetWork(SHIP, (c) => c), HULL = "";
let E = new LiveSea(PEOPLE, then), BOAT = "", TRIP = "", T0 = 0, MOVE: Move = "still", SINCE = 0, SEEN = new Set<string>(), RANG = "";
/** The boat's own positions, one a minute: sailing east at about 5 metres a second, off its way, still, dragging or lost. */
function kept(): LocKept[] {
  const out: LocKept[] = [], end = then(), from = MOVE === "sail" || MOVE === "off" ? T0 : Math.max(T0, SINCE - 120);
  for (let k = from; k <= end; k += 60) {
    if (MOVE === "blind" && k > SINCE) break;
    const run = MOVE === "sail" || MOVE === "off", lon = run ? (k - T0) * 45 : 200_000 + (MOVE === "drag" && k > SINCE ? 3_000 : (Math.floor(k / 60) % 2) * 40);
    out.push({ device: "p", seq: out.length + 1, t: k, lat: MOVE === "off" && k > end - 900 ? 20_000 : 0, lon, acc_m: 5, state: "ok" });
  }
  return out;
}
const here = (): LocPlace | null => { const k = kept().at(-1); return k && then() - k.t <= 300 ? [k.lat, k.lon] : null; };
function clear(): void { Object.assign(F, { reason: "", port: "", kind: "engine", note: "", why: "", tank: "", radius: "100", fix: "", msg: "", end: "" }); }
function seed(k = ""): void {
  AGO = 0; clear(); SEEN = new Set(); RANG = ""; E = new LiveSea(PEOPLE, then);
  const away = !["before", "warnings", "no_reason", "weather_unknown"].includes(k), n0 = now(), day = (n: number): string => new Date((n0 + n * 86_400) * 1000).toISOString().slice(0, 10);
  T0 = away ? n0 - 6_000 : n0; MOVE = "still"; SINCE = n0;
  BOAT = E.addVessel({ name: "1", usual_mms: 5_000, capacity: 40, needs: ["master"], wind_mms: 12_000, wave_mm: 1_500, by: "o1" }).id!;
  E.addCertificate("sky", "master", day(200), "o1"); E.addCertificate("cal", "master", day(k === "warnings" || k === "no_reason" ? -3 : 90), "o1");
  TRIP = E.plan({ vessel: BOAT, ref: "V-12", skipper: "sky", line: LINE, width_m: 2_000, leave: T0, deadline: T0 + (k === "late" ? 2 * H : 4 * H), crew: ["cal"], by: "sky" }).id!;
  const over = k === "return" || k === "warnings" || k === "no_reason";
  const forecast = (): void => { if (k !== "weather_unknown") E.setForecast({ voyage: TRIP, source: "sample", made: n0 - H, hours: Array.from({ length: 16 }, (_, i) => ({ t: n0 - H + i * H, wind_mms: over && i > 3 ? 15_000 : 7_000, wave_mm: 900 })) }); };
  if (!away) forecast();
  E.count(TRIP, 32, 0, "sky");
  if (away) {
    AGO = 6_000; E.readFuel(BOAT, T0, 400_000, "sky"); E.depart(TRIP, T0, "sky"); forecast(); AGO = 4_000; E.write({ vessel: BOAT, voyage: TRIP, t: then(), kind: "engine", note: t("brg_what_hint"), by: "cal" });
    AGO = 0; E.readFuel(BOAT, n0, 310_000, "sky"); MOVE = k === "off_route" ? "off" : "sail";
  }
  if (["holding", "dragged", "no_position"].includes(k)) {
    MOVE = "still"; SINCE = n0 - 600; AGO = 600; E.startWatch({ vessel: BOAT, kind: "anchor", place: [0, 200_000], radius_m: 100, by: "sky" }); AGO = 0;
    SINCE = k === "no_position" ? n0 - 400 : n0 - 180; MOVE = k === "dragged" ? "drag" : k === "no_position" ? "blind" : "still";
  }
  if (k === "overboard" || k === "overboard_end") { AGO = 240; press(); AGO = 0; }
  SHIP = new LiveMotion(PEOPLE, then); ABOARD = new LiveFleetWork(SHIP, (c) => c); HULL = SHIP.addUnit({ name: "1", kind: "vessel", by: "o1" }).id!;
  for (const [kind, low, high, value] of GAUGES) { ABOARD.setLimit({ unit: HULL, kind, low, high }, "o1"); ABOARD.gauge(HULL, kind, k === "readings" && kind === "bilge" ? 85 : value, k === "readings" && kind === "oil" ? n0 - 2 * H : n0 - 60); }
  if (k === "in_port") { MOVE = "still"; E.arrive(TRIP, t("brg_port"), n0, "sky"); }
}
const clock = (s: number): string => C.clock(s * 1000);
const num = (n: number, d = 0): string => new Intl.NumberFormat(C.locale(), { maximumFractionDigits: d }).format(n);
const miles = (m: number): string => num(m / 1_852, 1), knots = (mms: number): string => num((mms * 36) / 18_520, 1);
/** A position the way a radio operator reads it out: degrees and minutes, always left to right. */
const spot = (p: LocPlace): string => `<bdi dir="ltr">${([[p[0], "N", "S"], [p[1], "E", "W"]] as const).map(([v, a, b]) => { const u = Math.abs(v), g = Math.floor(u / 1_000_000); return `${g}° ${(((u - g * 1_000_000) * 60) / 1_000_000).toFixed(3)}′ ${v < 0 ? b : a}`; }).join("  ")}</bdi>`;
const mob = () => E.overboards.find((m) => m.closed === null);
const watch = () => E.watches.find((w) => w.vessel === BOAT && w.to === null);
const cloud = (type: string): UserState => LOG.events.find((e) => e.type === type)?.sync ?? "queued";
const PATH = "/motion/sea/bridge";

/** One press by anyone, signed in or not. A second press is counted: it may be a second person. */
function press(): void {
  const r = E.overboard(BOAT, kept());
  if (r.ok && !r.again) { const m = mob()!; LOG.emit("ManOverboard", { incident_id: m.id, vessel_id: BOAT, spot_marked: !m.old }); }
}
/** The alarm tone of the shared critical alert (ts/src/notify.ts). A browser with no sound still shows everything in words. */
function ring(): void { alertRing(feelFor("critical", { quiet: false, silent: false, lowData: false }).tones, EMULATOR_REGISTER.sounds.volume_gain[KIT.now().volume] ?? 0.06); }
/** Reads the boat's positions: a new anchor alarm and a boat off its way are written once, and an open alarm sounds again. */
function look(): void {
  const w = watch(), v = E.voyage(TRIP)!, open = w ? E.readWatch(w.id, kept()) : [];
  for (const { alarm } of open) if (!SEEN.has(alarm.id)) { SEEN.add(alarm.id); LOG.emit("AnchorDragged", { watch_id: w!.id, vessel_id: BOAT, watch: w!.kind, what: alarm.what }); }
  if (v.state === "under_way") for (const m of E.offLine(TRIP, kept())) if (!SEEN.has(`${m.what}${m.t}`)) { SEEN.add(`${m.what}${m.t}`); LOG.emit("RouteDeviated", { plan_id: TRIP, subject_id: BOAT, what: m.what }); }
  const m = mob(), sound = m ? `m${m.id}.${Math.floor((then() - m.t) / SEA.overboard.remind_s)}` : open.length ? `a${open[0]!.alarm.id}.${open[0]!.reached.length}` : "";
  if (sound && sound !== RANG) ring();
  RANG = sound;
}

// ---- the shell parts on this device (41 B)
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: document.querySelector("#screen h2")?.textContent?.trim() || t("sample_shop"), path: PATH }),
  entries: (): Entry[] => (GATE.limited ? [] : (["voyage", "log", "anchor", "noon"] as const).map((v): Entry => ({ id: v, kind: "action", title: tab(v), act: `view:${v}` }))),
  account: () => sampleAccount(t, GATE.role() || "staff", ["staff", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});
const tab = (v: View): string => (v === "voyage" ? t("brg_voyage", { ref: E.voyage(TRIP)?.ref ?? "" }) : t(v === "anchor" ? "brg_anchor" : v === "noon" ? "brg_noon" : "brg_log"));
const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
const field = (id: string, label: string, val: string, hint: string, extra = ""): string => `<label class="field" for="${id}"><span>${esc(label)}</span><input id="${id}" data-field="${id}" value="${esc(val)}" placeholder="${esc(hint)}" autocomplete="off"${extra}></label>`;

const ending = (o: string): string => t(o === "recovered" ? "brg_mob_recovered" : o === "handed_to_rescue" ? "brg_mob_handed" : "brg_mob_false");
function mobView(): string {
  const m = mob(); if (!m) return "";
  const p = here(), back = p ? E.wayBack(m.id, p) : null, may = GATE.open && !GATE.limited && ["sky", "m1", "o1"].includes(me());
  return `<section class="card mob" aria-live="assertive" aria-labelledby="mTitle"><h2 id="mTitle">${alertTagHtml(t, "sos")} ${esc(t("brg_mob"))}</h2><p>${esc(t("brg_mob_at", { time: clock(m.t) }))} ${chip(cloud("ManOverboard"))}</p>
    ${back && m.place ? `<p class="big">${esc(t("brg_mob_go", { n: num(back.distance_m), deg: `${String(back.bearing).padStart(3, "0")}°` }))}</p>` : ""}
    ${m.place ? `<p>${esc(t("brg_mob_spot"))}: <strong>${spot(m.place)}</strong></p>${m.old ? `<p><strong>${esc(t("brg_mob_old"))}</strong></p>` : ""}` : `<p><strong>${esc(t("brg_mob_none"))}</strong></p>`}
    <p><strong>${esc(t("brg_mob_call"))}</strong></p><p>${esc(t("brg_mob_told"))}</p>
    ${!may ? `<p>${esc(t("brg_mob_who"))}</p>` : F.end ? `<div role="alertdialog" aria-labelledby="mSure"><h3 id="mSure">${esc(ending(F.end))}: ${esc(t("brg_sure"))}</h3><div class="acts"><button class="primary" data-act="mobend:yes">${esc(t("ppl_sv_yes"))}</button><button class="secondary" data-act="mobend:no">${esc(t("ppl_sv_no"))}</button></div></div>`
      : `<h3>${esc(t("brg_mob_how"))}</h3><div class="acts">${SEA.overboard.outcomes.map((o) => `<button class="secondary" data-act="mobend:${o}">${esc(ending(o))}</button>`).join("")}</div>`}</section>`;
}
function weatherCard(): string {
  const w = E.weather(TRIP);
  return `<section class="card" aria-labelledby="wT"><h3 id="wT">${esc(t("brg_weather"))}</h3><p>${esc(w.answer === "return_to_port" ? t("brg_w_over", { time: clock(w.at!) }) : t(w.answer === "within_limits" ? "brg_w_in" : "brg_w_unknown"))}</p>${w.made ? `<p class="sub">${esc(t("brg_w_from", { time: clock(w.made) }))}</p>` : ""}</section>`;
}
const warnText = (x: VoWarn): string => (x === "certificate_expired" ? t("brg_b_expired") : x === "certificate_missing" ? t("brg_b_missing") : x === "over_capacity" ? t("brg_b_over") : x === "rest_short" ? t("brg_b_rest") : x === "weather_over_limits" ? t("brg_w_over", { time: clock(E.weather(TRIP).at ?? then()) }) : t("brg_w_unknown"));
function people(): string {
  const v = E.voyage(TRIP)!, b = E.vessel(BOAT)!;
  return `<section class="card" aria-labelledby="pT"><h3 id="pT">${esc(t("brg_people", { n: num(v.passengers), max: num(b.capacity ?? 0) }))}</h3>${v.over ? alertNoteHtml(t, { word: "please_check", text: t("brg_b_over") }) : ""}<div class="acts"><button class="secondary" data-act="count:on">${esc(t("brg_one_on"))}</button><button class="secondary" data-act="count:off"${v.passengers ? "" : " disabled"}>${esc(t("brg_one_off"))}</button></div></section>`;
}
function leaving(): string {
  const warns = E.before(TRIP), hard = warns.filter((w) => (SEA.before.needs_reason as readonly string[]).includes(w)), can = me() !== "cal";
  return `<section class="card" aria-labelledby="bT"><h3 id="bT">${esc(t("brg_before"))}</h3>${warns.length ? warns.map((x) => (hard.includes(x) ? alertNoteHtml(t, { word: "please_check", text: warnText(x) }) : noticeHtml(t, { level: "info", text: warnText(x) }))).join("") : `<p>${esc(t("brg_b_none"))}</p>`}
    ${hard.length && can ? `${F.msg ? noticeHtml(t, { level: "error", text: F.msg, field: "reason", how: t("brg_reason_hint") }) : ""}${field("reason", t("brg_reason"), F.reason, t("brg_reason_hint"))}` : ""}${can ? `<div class="acts"><button class="primary" data-act="leave">${esc(t("brg_leave"))}</button></div>` : `<p class="sub">${esc(t("fd_ask_manager"))}</p>`}</section>`;
}
const gaugeWord = (k: FwGauge): string => t(k === "engine_heat" ? "brg_g_engine" : k === "oil" ? "brg_g_oil" : k === "battery" ? "brg_g_battery" : "brg_g_bilge");
/** What each sensor on board says now. One that went quiet is said to be silent, never fine. */
function board(): string {
  const rows = ABOARD.board(HULL).map((g) => { const [, , , , part, unit] = GAUGES.find((x) => x[0] === g.kind)!; return { ...g, text: g.value === null ? "" : `${num(g.value / part, part > 1 ? 1 : 0)} ${unit}` }; }), odd = rows.filter((g) => g.says !== "ok");
  return `<section class="card" aria-labelledby="oT"><h3 id="oT">${esc(t("brg_board"))}</h3>${odd.map((g) => alertNoteHtml(t, { word: "please_check", text: `${gaugeWord(g.kind)}: ${g.says === "silent" ? t("brg_g_silent") : `${g.text}. ${t(g.says === "low" ? "brg_g_low" : "brg_g_high")}`}` })).join("")}${rows.filter((g) => g.says === "ok").map((g) => `<div class="row"><span>${esc(gaugeWord(g.kind))}</span><strong><bdi dir="ltr">${esc(g.text)}</bdi></strong></div>`).join("")}<p class="sub">${esc(t("brg_g_rule"))}</p></section>`;
}
function voyageView(): string {
  const v = E.voyage(TRIP)!, k = kept(), a = E.arrival(TRIP, k), off = v.state === "under_way" ? E.offLine(TRIP, k).at(-1) : undefined, can = me() !== "cal";
  const state = v.state === "planned" ? "brg_planned" : v.state === "under_way" ? "brg_under_way" : v.state === "in_port" ? "brg_in_port" : "brg_ended";
  const head = `<h2>${esc(tab("voyage"))}</h2><p>${esc(t("brg_boat", { n: 1 }))} · <strong>${esc(t(state))}</strong></p>`;
  if (v.state === "planned") return `${head}${leaving()}<div class="pair">${weatherCard()}${people()}${board()}</div>`;
  if (v.state === "ended") return head;
  const sail = v.state === "under_way" ? `<section class="card" aria-labelledby="aT"><h3 id="aT">${esc(a ? t("brg_eta", { time: clock(a.at) }) : t("brg_under_way"))}</h3>${a?.late_s ? alertNoteHtml(t, { word: "overdue", text: t("brg_late", { n: num(Math.ceil(a.late_s / 60)) }) }) : ""}${a ? `<p>${esc(t("brg_left", { n: miles(a.left_m) }))}</p><p>${esc(t("brg_speed", { n: knots(a.speed_mms) }))}</p>${a.source === "usual_speed" ? `<p class="sub">${esc(t("brg_usual"))}</p>` : ""}` : ""}${off?.what === "left" ? alertNoteHtml(t, { word: "please_check", text: t("brg_off_line", { time: clock(off.t) }) }) : `<p>${esc(t("brg_on_line"))}</p>`}</section>` : "";
  const port = !can ? "" : v.state === "in_port" ? `<div class="acts"><button class="primary" data-act="leave">${esc(t("brg_leave"))}</button></div>`
    : `<section class="card" aria-label="${esc(t("brg_port"))}">${F.msg ? noticeHtml(t, { level: "error", text: F.msg, field: "port", how: t("fd_type_again") }) : ""}${field("port", t("brg_port"), F.port, t("brg_port_hint"))}<div class="acts"><button class="primary" data-act="arrive">${esc(t("brg_arrived"))}</button><button class="secondary" data-act="arrive:last">${esc(t("brg_end"))}</button></div></section>`;
  return `${head}${v.state === "in_port" ? port : ""}<div class="pair">${sail}${weatherCard()}${v.state === "in_port" ? "" : port}${people()}${board()}</div>`;
}
/** What a logbook line says. The engine's own words for a warning or an outcome are shown in the reader's language; the weather that stood
 *  against leaving is named without a time, because the line belongs to its own day and not to today's forecast. */
function said(e: VoLogLine): string {
  const over = /^man overboard: (\w+)$/.exec(e.note), m = /^([a-z_]+(?:, [a-z_]+)*): (.*)$/s.exec(e.note);
  if (e.kind === "incident" && over) return `${t("brg_mob")}: ${ending(over[1]!)}`;
  if (e.kind === "departure" && m && m[1]!.split(", ").every((x) => (SEA.before.needs_reason as readonly string[]).includes(x))) return `${m[1]!.split(", ").map((x) => (x === "weather_over_limits" ? `${t("brg_weather")}.` : warnText(x as VoWarn))).join(" ")} ${m[2]}`;
  return e.note;
}
const kindWord = (k: string): string => (k === "departure" ? t("brg_k_departure") : k === "arrival" ? t("brg_k_arrival") : k === "engine" ? t("brg_k_engine") : k === "watch" ? t("brg_k_watch") : k === "drill" ? t("brg_k_drill") : k === "fuel" ? t("brg_k_fuel") : k === "weather" ? t("brg_weather") : k === "incident" ? t("brg_k_incident") : t("brg_k_other"));
function logView(): string {
  const mine = E.log.filter((x) => x.vessel === BOAT).slice(-10).reverse();
  return `<h2>${esc(t("brg_log"))}</h2><div class="acts"><button class="primary" data-act="view:write">${esc(t("brg_write"))}</button></div><section class="card">${mine.length ? mine.map((e) => `<div class="row"><div><strong>${esc(kindWord(e.kind))} · ${esc(clock(e.t))}</strong><span>${esc(said(e))}</span><span class="sub">${esc(NAME[e.by] ?? "")}${e.corrects ? ` · ${esc(t("brg_corrects"))}` : ""}</span></div>${E.log.some((x) => x.corrects === e.id) ? "" : `<button class="secondary" data-act="fix:${e.id}">${esc(t("brg_correct"))}</button>`}</div>`).join("") : `<p class="sub">${esc(t("brg_none"))}</p>`}</section><p class="sub">${esc(t("brg_sealed"))}</p>`;
}
const KINDS: VoLogKind[] = ["engine", "fuel", "weather", "watch", "drill", "incident", "other"];
function writeView(): string {
  const was = E.log.find((x) => x.id === F.fix), err = F.msg ? noticeHtml(t, { level: "error", text: F.msg, field: "note", how: t("fd_type_again") }) : "";
  return `${backLink()}<h2>${esc(t(was ? "brg_correct" : "brg_write"))}</h2>${was ? `<p>${esc(kindWord(was.kind))} · ${esc(clock(was.t))}: ${esc(said(was))}</p>` : `<label class="field" for="kind"><span>${esc(t("brg_kind"))}</span><select id="kind" data-field="kind" data-order="alpha">${KINDS.map((k) => `<option value="${k}"${k === F.kind ? " selected" : ""}${k === "other" ? ' data-place="last"' : ""}>${esc(kindWord(k))}</option>`).join("")}</select></label>`}
    ${err}${!was && F.kind === "fuel" ? field("tank", t("brg_tank"), F.tank, "310", ' inputmode="numeric"') : ""}${field("note", t("brg_what"), F.note, t("brg_what_hint"))}${was ? field("why", t("brg_reason"), F.why, t("brg_reason")) : ""}<div class="acts"><button class="primary" data-act="write">${esc(t("save"))}</button></div><p class="sub">${esc(t("brg_sealed"))}</p>`;
}
function anchorCard(): string {
  const w = watch(); if (!w) return "";
  return E.readWatch(w.id, kept()).map(({ alarm: a }) => `<section class="card">${alertNoteHtml(t, { word: "urgent", text: t(a.what === "outside" ? "brg_outside" : "brg_blind", { time: clock(a.what === "outside" ? a.t : a.t - SEA.watch.blind_s) }), how: t("brg_ladder") })}${GATE.open ? `<div class="acts"><button class="secondary" data-act="answer:${a.id}:checked_holding">${esc(t("brg_holding"))}</button><button class="secondary" data-act="answer:${a.id}:moving_on_purpose">${esc(t("brg_moving"))}</button><button class="secondary" data-act="answer:${a.id}:dragging_acted">${esc(t("brg_dragging"))}</button></div>` : ""}</section>`).join("");
}
function anchorView(): string {
  const w = watch(), open = w ? E.readWatch(w.id, kept()).length : 0, p = here();
  return `<h2>${esc(t("brg_anchor"))}</h2>${w ? `<section class="card">${open || !p ? "" : `<p><strong>${esc(t("brg_inside"))}</strong></p>`}<p>${esc(t("brg_radius"))}: ${esc(num(w.radius_m))}</p><div class="acts"><button class="secondary" data-act="unwatch"${open ? " disabled" : ""}>${esc(t("brg_stop"))}</button></div><p class="sub">${esc(t("brg_ladder"))}</p></section>`
    : `<section class="card">${F.msg ? noticeHtml(t, { level: "error", text: F.msg, field: "radius", how: t("fd_type_again") }) : ""}${p ? "" : noticeHtml(t, { level: "warning", text: t("brg_no_place") })}${field("radius", t("brg_radius"), F.radius, "100", ' inputmode="numeric"')}<div class="acts"><button class="primary" data-act="watch"${p ? "" : " disabled"}>${esc(t("brg_start"))}</button></div><p class="sub">${esc(t("brg_ladder"))}</p></section>`}`;
}
function noonView(): string {
  const v = E.voyage(TRIP)!, done = E.noons.filter((n) => n.voyage === TRIP && n.confirmed).at(-1), r = done ?? (v.left !== null ? E.noon(TRIP, then(), kept(), me()).report : undefined);
  const fuel = r?.fuel_ml === null || r?.fuel_ml === undefined ? t("brg_used_none") : t("brg_used", { n: num(r.fuel_ml / 1000) });
  return `<h2>${esc(t("brg_noon"))}</h2>${r ? `<section class="card"><p>${esc(clock(r.from))} – ${esc(clock(r.to))}</p><p>${esc(t("brg_sailed", { n: miles(r.distance_m) }))}</p><p>${esc(t("brg_speed", { n: knots(r.speed_mms) }))}</p><p>${esc(fuel)}</p><p>${esc(t("brg_gaps", { n: num(r.gaps) }))}</p>${r.arrives ? `<p>${esc(t("brg_eta", { time: clock(r.arrives) }))}</p>` : ""}${done ? noticeHtml(t, { level: "success", text: t("brg_confirmed") }) : me() === v.skipper ? `<div class="acts"><button class="primary" data-act="confirm:${r.id}">${esc(t("brg_confirm"))}</button></div>` : `<p class="sub">${esc(t("brg_only_skipper"))}</p>`}</section>` : `<p class="sub">${esc(t("brg_none"))}</p>`}`;
}
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "motion.bridge", "Bridge", { short_side: 768, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
function draw(): void { if (!TRIP) return; drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the voyage, the logbook, the anchor watch and the report; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH, step: S.view === "voyage" ? undefined : S.view } : null),
    state: S, keys: ["view"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function back(): void { F.msg = ""; if (TRAIL?.canBack()) TRAIL.back(); else { S.view = S.view === "write" ? "log" : "voyage"; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-motion")}</span><strong>${esc(t("title"))}</strong>${bar}</header><div class="mobbar"><button class="mobbtn" data-act="mob">${icon("ui-warning")}<span>${esc(t("brg_mob"))}</span></button></div>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${mobView()}${anchorCard()}${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    const tabs = GATE.limited ? "" : `<div class="acts" role="group" data-order="fixed" data-why="most_used">${(["voyage", "log", "anchor", "noon"] as const).map((v) => `<button class="secondary" data-act="view:${v}" aria-pressed="${S.view === v || (v === "log" && S.view === "write")}">${esc(tab(v))}</button>`).join("")}</div>`;
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${mobView()}${GATE.limited ? `<p class="sub">${esc(t("brg_none"))}</p>` : `${anchorCard()}${tabs}${S.view === "log" ? logView() : S.view === "write" ? writeView() : S.view === "anchor" ? anchorView() : S.view === "noon" ? noonView() : voyageView()}`}<p class="sub">${esc(t("brg_rule"))}</p></div>${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function leave(): void {
  const v = E.voyage(TRIP)!, r = v.state === "in_port" ? E.leavePort(TRIP, then(), me()) : E.depart(TRIP, then(), me(), F.reason);
  if (!r.ok) { F.msg = r.why === "needs_reason" ? t("brg_need") : ""; return; }
  if (v.calls.length === 0) { T0 = then(); LOG.emit("TripStarted", { trip_id: TRIP, unit_id: BOAT }); }
  else T0 = then() - Math.floor(200_000 / 45);
  MOVE = "sail"; F.msg = ""; F.reason = "";
}
function arrive(last: boolean): void {
  const k = kept(), v = E.voyage(TRIP)!, r = E.arrive(TRIP, F.port, then(), me(), last);
  if (!r.ok) { F.msg = r.why === "port_missing" ? t("brg_port_hint") : ""; return; }
  F.port = ""; F.msg = "";
  if (last) { const x = E.voyageReport(TRIP, k)!; LOG.emit("TripEnded", { trip_id: TRIP, unit_id: BOAT, distance_m: x.distance_m, duration_s: v.ended! - v.left! }); }
  MOVE = "still"; SINCE = then();
}
function write(): void {
  if (F.fix) { const r = E.correct(F.fix, F.note, F.why, me()); if (!r.ok || !F.note.trim()) { F.msg = t(F.note.trim() ? "brg_reason" : "brg_what"); return; } }
  else {
    if (!F.note.trim()) { F.msg = t("brg_what"); return; }
    if (F.kind === "fuel" && F.tank) { if (!/^\d{1,7}$/.test(F.tank)) { F.msg = t("brg_tank"); return; } E.readFuel(BOAT, then(), Number(F.tank) * 1000, me()); }
    E.write({ vessel: BOAT, voyage: TRIP, t: then(), kind: F.kind, note: F.note, by: me() });
  }
  clear(); S.view = "log";
}
function act(a: string): void {
  if (a === "mob") { press(); draw(); look(); return; }                              // before the lock: one press by anyone, never refused
  if (GATE.act(a)) return;
  const [k = "", v = "", x = ""] = a.split(":");
  if (k === "back") { back(); return; }
  if (k === "mobend" && GATE.open && !GATE.limited) { const m = mob(); if (v === "no") F.end = ""; else if (v !== "yes") F.end = v; else if (m && F.end) { E.closeOverboard(m.id, F.end, me()); F.end = ""; } draw(); return; }   // ending a search is asked twice: one stray tap never stops it
  if (!GATE.open || GATE.limited) { draw(); return; }
  if (k === "view") { clear(); S.view = v as View; }
  else if (k === "leave") leave();
  else if (k === "arrive") arrive(v === "last");
  else if (k === "count") E.count(TRIP, v === "on" ? 1 : 0, v === "off" ? 1 : 0, me());
  else if (k === "fix") { clear(); F.fix = v; S.view = "write"; }
  else if (k === "write") write();
  else if (k === "watch") { const p = here(), n = /^\d{1,5}$/.test(F.radius) ? Number(F.radius) : 0; const r = p ? E.startWatch({ vessel: BOAT, kind: "anchor", place: p, radius_m: n, by: me() }) : { ok: false }; F.msg = r.ok ? "" : t("brg_range", { a: num(SEA.watch.radius_m[0]), b: num(SEA.watch.radius_m[1]) }); }
  else if (k === "unwatch") E.stopWatch(watch()?.id ?? "", me());
  else if (k === "answer") E.answerAlarm(watch()?.id ?? "", v, x, me());
  else if (k === "confirm") E.confirmNoon(v, me());
  draw();
}
const STATES = ["lock_screen", "duress", "before", "warnings", "no_reason", "weather_unknown", "under_way", "late", "off_route", "return", "in_port", "logbook", "write", "holding", "dragged", "no_position", "report", "overboard", "overboard_end", "readings"];
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STATES, (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); seed(); S.view = "voyage"; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(k); S.view = k === "logbook" ? "log" : k === "write" ? "write" : ["holding", "dragged", "no_position"].includes(k) ? "anchor" : k === "report" ? "noon" : "voyage"; if (k === "no_reason") act("leave"); if (k === "overboard_end") F.end = "false_alarm"; look(); draw(); }); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  const typed = (e: Event): void => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const k = el.dataset["field"], v = plain(el.value).slice(0, 200); if (k === "kind") { F.kind = v as VoLogKind; draw(); } else if (k === "reason" || k === "port" || k === "note" || k === "why" || k === "tank" || k === "radius") F[k] = v; };
  document.addEventListener("input", typed);
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; const typing = (document.activeElement as HTMLElement | null)?.matches("#screen input, #screen select"); LOG.tick(S.online, false, S.ticks, () => undefined); if (GATE.tick()) draw(); if (S.ticks % 25 === 0) { look(); if (mob() && !typing) draw(); } }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
