/** LynkMotion Air drone pilot (build section 7B; LOCATION UPDATE, master blueprint section 91, emulator motion.drone_pilot): the phone of
 *  the person flying a drone. Where, how far and how high, whether that touches a known zone with rules, what stands against leaving,
 *  take-off and landing, the time to be down, the log, faults and the pilot's own hours. The real engine is ts/src/airlive.ts LiveAir and
 *  it works with no connection. Zones come only from the official data partner with their source and time; none known is never called
 *  allowed, and old or missing zones are "not known". In a zone, or where the zones are not known, the pilot writes who gave permission,
 *  and it stays with the flight. No place is ever in an event. It is advisory: it never gives permission to fly. Sample data only. */
import { alertNoteHtml } from "../../../ts/src/alertcard.js";
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, EventLog, Words, appShortFooter, applyRoot, esc, panelChange, panelHtml, plain, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { FLIGHTS } from "../../../ts/src/flights.generated.js";
import { LiveAir } from "../../../ts/src/airlive.js";
import type { AvBlock, AvZone } from "../../../ts/src/airlive.js";
import type { LocPlace } from "../../../ts/src/location.js";

declare const DATA: Build;
type View = "flight" | "faults" | "hours";
const VIEWS: readonly View[] = ["flight", "faults", "hours"];
const S: PanelState & { view: View; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "flight", ticks: 0 };
/** What the pilot chose for this flight, and what is typed in the boxes. */
const P = { place: 1, far: 100, high: 30, long: 15 };
const F = { reason: "", permit: "", minutes: "", why: "", landings: "1", night: "0", text: "", serious: false, msg: "", at: "" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so a log is really its pilot's. 8642 is the sample
 *  duress PIN: the phone looks the same but shows no flight, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "pil", name: "Paul", role: "staff", pin: "1357", duress: "8642" },
  { person: "pi2", name: "Marie", role: "staff", pin: "3690" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "motion-drone-pilot", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engine, with a sample drone and sample zones
const M = 60, H = 3_600, D = 86_400, BATTERY_S = 28 * M;
const PEOPLE = [{ id: "pil", role: "pilot" }, { id: "pi2", role: "pilot" }, { id: "m1", role: "manager" }, { id: "o1", role: "owner" }, { id: "eng", role: "engineer" }];
const NAME: Record<string, string> = { ...Object.fromEntries(STAFF.staff.map((p) => [p.person, p.name])), eng: "David" };
let AGO = 0; const now = (): number => Math.floor(Date.now() / 1000), then = (): number => now() - AGO;
const me = (): string => GATE.me()?.person ?? "";
const boss = (): boolean => me() === "m1" || me() === "o1";
let E = new LiveAir(PEOPLE, then), CRAFT = "", FL = "", REFS = 0, SENT = false, ALLOWED: string[] = [];
/** The three sample places, as whole micro-degrees: the first is about 300 m from the edge of zone 1, the second is inside it, and over the third zone 2 begins at 60 m. */
const PLACES: readonly LocPlace[] = [[0, 0], [0, 47_600], [300_000, 0]];
const iso = (s: number): string => new Date(s * 1000).toISOString().slice(0, 10);
function zoneList(extra: boolean): AvZone[] {
  const all = { starts: null, ends: null };
  return [{ id: "z1", name: t("drn_zone", { n: 1 }), zone: { shape: "circle", lat: 0, lon: 47_600, radius_m: 5_000 }, from_m: 0, to_m: 1_000, ...all }, { id: "z2", name: t("drn_zone", { n: 2 }), zone: { shape: "circle", lat: 300_000, lon: 0, radius_m: 3_000 }, from_m: 60, to_m: 1_000, ...all },
    ...(extra ? [{ id: "z3", name: t("drn_zone", { n: 3 }), zone: { shape: "circle" as const, lat: 0, lon: 0, radius_m: 1_000 }, from_m: 0, to_m: 500, ...all }] : [])];
}
const pilotNow = (): string => (me() === "pi2" ? "pi2" : "pil");
/** The plan for this flight is made again whenever something is chosen and at take-off, so its time to be down starts when it leaves. */
function replan(): string {
  const f = E.flight(FL), pilot = f?.state === "planned" && boss() ? f.pilot : pilotNow(); if (f?.state === "planned") E.cancel(FL, boss() ? me() : f.pilot);
  const at = t("drn_place", { n: P.place }), r = E.plan({ craft: CRAFT, ref: `D-${++REFS}`, pilot, from: at, to: at, leave: then(), deadline: then() + P.long * M, endurance_s: BATTERY_S, souls: 0, by: boss() ? me() : pilot });
  FL = r.id ?? ""; return r.why ?? "";
}
function wipe(): void { Object.assign(F, { reason: "", permit: "", minutes: "", why: "", landings: "1", night: "0", text: "", serious: false, msg: "", at: "" }); }
function fresh(): void { wipe(); SENT = false; ALLOWED = []; Object.assign(P, { place: 1, far: 100, high: 30, long: 15 }); }
function seed(k = ""): void {
  AGO = 0; fresh(); FL = ""; REFS = 0; E = new LiveAir(PEOPLE, then); const n0 = now(), at = t("drn_place", { n: 1 });
  CRAFT = E.addCraft({ name: "1", kind: "drone", airframe_s: 61 * H, landings: 212, needs: ["remote"], by: "o1" }).id!;
  E.addCertificate("pil", "remote", iso(n0 + (k === "needs_reason" ? -2 : 140) * D), "m1"); E.addCertificate("pi2", "remote", iso(n0 + 60 * D), "m1");
  E.setDutyRule({ flight_s: 8 * H, duty_s: 13 * H, rest_s: 10 * H, source: "sample", by: "o1" });
  E.addInspection({ craft: CRAFT, name: "1", measure: "airframe_seconds", every: 25 * H, by: "m1" });
  for (let i = 4; i > 0; i--) { AGO = i * D; const off = n0 - i * D, air = (11 + i) * M; AGO -= air; const id = E.plan({ craft: CRAFT, ref: `D-${++REFS}`, pilot: "pil", from: at, to: at, leave: off, deadline: off + 20 * M, endurance_s: BATTERY_S, souls: 0, by: "m1" }).id!;
    E.start(id, off, "m1", t("drn_reason_hint")); E.land(id, off + air, "pil"); E.writeLog(id, { off_stand: off, take_off: off, landing: off + air, on_stand: off + air, landings: 1, night_s: 0 }, "pil"); if (i > 1) E.confirmLog(id, "pil"); }
  AGO = 2 * D; const d = E.defect(CRAFT, t("drn_what_hint"), k === "grounded", "pi2").id!; AGO = 0;
  if (k !== "grounded") { E.fix(d, "x", "eng"); if (k !== "faults") E.release(d, "m1"); }
  if (k !== "no_zones") E.setZones(t("bd_sample"), n0 - (k === "old_zones" ? 30 : 2) * H, zoneList(k === "new_zone"));
  if (k === "in_zone") P.place = 2;
  const off = ["flying", "extend_error", "new_zone"].includes(k) ? 6 : ["late", "landed", "log_error", "confirmed"].includes(k) ? 18 : 0;
  if (off) { AGO = off * M; replan(); E.start(FL, then(), "m1"); SENT = true; AGO = 0; }
  else replan();
  if (["landed", "log_error", "confirmed"].includes(k)) { E.land(FL, n0 - 4 * M, "pil"); if (k === "confirmed") { savelog(); E.confirmLog(FL, "pil"); } }
}
const clock = (s: number): string => C.clock(s * 1000);
const num = (n: number): string => new Intl.NumberFormat(C.locale(), { maximumFractionDigits: 1 }).format(n);
/** Hours and minutes as pilots write them, 1:25. */
const hm = (s: number): string => `${num(Math.floor(s / H))}:${new Intl.NumberFormat(C.locale(), { minimumIntegerDigits: 2 }).format(Math.floor((s % H) / M))}`;
const PATH = "/motion/air/drone";

// ---- the shell parts on this device (41 B)
const tab = (v: View): string => t(v === "flight" ? "drn_flight" : v === "faults" ? "drn_faults" : "drn_hours");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: document.querySelector("#screen h2")?.textContent?.trim() || t("sample_shop"), path: PATH }),
  entries: (): Entry[] => (GATE.limited ? [] : VIEWS.map((v): Entry => ({ id: v, kind: "action", title: tab(v), act: `view:${v}` }))),
  account: () => sampleAccount(t, GATE.role() || "staff", ["staff", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});
const NUMBERS = ' inputmode="numeric"';
const field = (id: string, label: string, val: string, hint: string, extra = ""): string => `<label class="field" for="${id}"><span>${esc(label)}</span><input id="${id}" data-field="${id}" value="${esc(val)}" placeholder="${esc(hint)}" autocomplete="off"${extra}></label>`;
const chooseBox = (id: keyof typeof P, label: string, list: readonly number[], word: (n: number) => string): string => `<label class="field" for="p_${id}"><span>${esc(label)}</span><select id="p_${id}" data-pick="${id}" data-order="fixed" data-why="${id === "place" ? "numbered" : "time_size"}">${list.map((n) => `<option value="${n}"${P[id] === n ? " selected" : ""}>${esc(word(n))}</option>`).join("")}</select></label>`;
const err = (at: string, how: string): string => (F.msg && F.at === at ? noticeHtml(t, { level: "error", text: F.msg, field: at, how }) : "");
const warn0 = (at: string, msg: string): void => { F.at = at; F.msg = msg; };
const card = (id: string, title: string, body: string): string => `<section class="card" aria-labelledby="${id}"><h3 id="${id}">${esc(title)}</h3>${body}</section>`;
const blockWord = (b: AvBlock): string => t(b === "grounding_defect" ? "drn_grounded" : b === "inspection_due" ? "drn_b_inspection" : b === "certificate_expired" ? "drn_b_expired" : b === "certificate_missing" ? "drn_b_missing" : "drn_b_duty");
/** The zones for the time this flight takes: from now until its time to be down, or a little longer when it is already late. */
const zones = (): ReturnType<LiveAir["droneCheck"]> => { const f = E.flight(FL), n = then(); return E.droneCheck({ way: [PLACES[P.place - 1]!], margin_m: P.far, height_m: P.high, from: n, to: Math.max(n + M, f?.state === "airborne" ? f.deadline : n + P.long * M) }); };
function zoneCard(): string {
  const z = zones(), src = z.source ? `<p class="sub">${esc(t("drn_from", { source: z.source, time: `${C.date(z.made! * 1000)}, ${clock(z.made!)}` }))}</p>` : "";
  const says = z.answer === "in_zone" ? alertNoteHtml(t, { word: "please_check", text: t("drn_in", { zones: z.zones.join(", ") }), how: t("drn_in_how") }) : z.answer === "unknown" ? alertNoteHtml(t, { word: "please_check", text: t("drn_unknown"), how: t("drn_unknown_how") }) : `<p>${esc(t("drn_free"))}</p><p class="sub">${esc(t("drn_free_more"))}</p>`;
  return card("zT", t("drn_zones"), `${says}${src}${z.answer === "none_known" ? "" : `${err("permit", t("drn_permit_hint"))}${field("permit", t("drn_permit"), F.permit, t("drn_permit_hint"))}`}`);
}
function planView(): string {
  const f = E.flight(FL), blocks = f ? E.before(FL) : [], grounded = blocks.includes("grounding_defect"), held = !f || grounded || (blocks.length > 0 && !boss());
  const where = `<section class="card" aria-label="${esc(t("drn_where"))}"><div class="four">${chooseBox("place", t("drn_where"), [1, 2, 3], (n) => t("drn_place", { n: num(n) }))}${chooseBox("far", t("drn_far"), [50, 100, 200, 500], num)}${chooseBox("high", t("drn_high"), [30, 60, 90, 120], num)}${chooseBox("long", t("drn_long"), [10, 15, 20, 30], num)}</div>${f ? `<p class="sub">${esc(t("drn_battery", { time: clock(then() + BATTERY_S) }))}</p>` : noticeHtml(t, { level: "error", text: t("drn_no_battery"), field: "p_long", how: t("drn_battery", { time: clock(then() + BATTERY_S) }) })}</section>`;
  const before = card("bT", t("drn_before"), `${blocks.map((b) => alertNoteHtml(t, { word: "please_check", text: blockWord(b) })).join("") || `<p>${esc(t("drn_b_none"))}</p>`}${blocks.length && !grounded ? (boss() ? `${err("reason", t("drn_reason_hint"))}${field("reason", t("drn_reason"), F.reason, t("drn_reason_hint"))}` : `<p>${esc(t("drn_ask"))}</p>`) : ""}`);
  return `<div class="flow">${blocks.length ? before : ""}${where}${zoneCard()}${blocks.length ? "" : before}</div><button class="primary go" data-act="up"${held ? " disabled" : ""}>${esc(t("drn_up"))}</button>`;
}
function airView(): string {
  const f = E.flight(FL)!, n = then(), late = n > f.deadline, z = zones(), told = SENT || S.online || LOG.events.some((e) => e.type === "TripStarted" && (e.payload as { trip_id?: string }).trip_id === FL && e.sync === "accepted");
  // a zone the pilot had no permission for when leaving (a new one, or one that starts now) means: come down
  const fresh0 = z.zones.filter((x) => !ALLOWED.includes(x)), zone = fresh0.length ? alertNoteHtml(t, { word: "urgent", text: t("drn_in", { zones: fresh0.join(", ") }), how: t("drn_now") }) : z.zones.length ? `<p>${esc(t("drn_in", { zones: z.zones.join(", ") }))}</p><p class="sub">${esc(f.reason)}</p>` : "";
  return `${zone}${late ? alertNoteHtml(t, { word: "urgent", text: told ? t("drn_late") : t("drn_offline"), how: t("drn_now") }) : told ? "" : noticeHtml(t, { level: "warning", text: t("drn_offline") })}
    ${card("aT", t("drn_flying"), `${late ? "" : `<p class="big">${esc(t("drn_left", { n: num(Math.ceil((f.deadline - n) / M)) }))}</p>`}<p>${esc(t("drn_land_by", { time: clock(f.deadline) }))}</p><p>${esc(t("drn_battery", { time: clock(f.off! + f.endurance_s) }))}</p>`)}
    ${flies() ? `<button class="primary go" data-act="down">${esc(t("drn_down"))}</button>${card("mT", t("drn_more"), `${err("minutes", F.msg === t("drn_no_battery") ? t("drn_battery", { time: clock(f.off! + f.endurance_s) }) : t("drn_least"))}${field("minutes", t("drn_minutes"), F.minutes, "5", NUMBERS)}${err("why", t("drn_why_hint"))}${field("why", t("drn_reason"), F.why, t("drn_why_hint"))}<button class="secondary" data-act="extend">${esc(t("drn_more"))}</button>`)}` : ""}`;
}
const flies = (): boolean => me() === E.flight(FL)?.pilot || boss();
function logView(): string {
  const f = E.flight(FL)!, l = E.current(FL), pilot = me() === f.pilot, facts = `<p>${esc(t("drn_up"))}: <strong>${esc(clock(f.off!))}</strong></p><p>${esc(t("drn_down"))}: <strong>${esc(clock(f.down!))}</strong></p><p>${esc(t("drn_air", { n: hm(f.down! - f.off!) }))}</p>`;
  const more = l?.confirmed ? `<p>${esc(t("drn_landings"))}: ${esc(num(l.landings))}</p><p>${esc(t("drn_night_is", { n: hm(l.night_s) }))}</p>${noticeHtml(t, { level: "success", text: t("drn_confirmed") })}` : pilot ? `${err("landings", t("drn_least"))}${field("landings", t("drn_landings"), F.landings, "1", NUMBERS)}${err("night", wholeOf(F.night) === null ? t("drn_whole") : t("drn_air", { n: hm(f.down! - f.off!) }))}${field("night", t("drn_night"), F.night, "0", NUMBERS)}<button class="primary" data-act="confirm" data-saves>${esc(t("drn_confirm"))}</button>` : `<p>${esc(t("drn_only"))}</p>`;
  return `${card("lT", t("drn_log"), `${facts}${f.reason ? `<p class="sub">${esc(t("drn_reason"))}: ${esc(f.reason)}</p>` : ""}${more}`)}<button class="${l?.confirmed ? "primary" : "secondary"}" data-act="again">${esc(t("drn_again"))}</button>`;
}
function flightView(): string {
  const f = E.flight(FL), state = f?.state;
  return `<h2>${esc(t("drn_craft", { n: E.craft(CRAFT)!.name }))}${state === "airborne" || state === "landed" ? ` · ${esc(t("drn_place", { n: num(P.place) }))}` : ""}</h2>${state === "airborne" ? airView() : state === "landed" ? logView() : planView()}`;
}
function faultsView(): string {
  const mine = E.defects.filter((d) => d.craft === CRAFT).slice().reverse();
  return `<h2>${esc(t("drn_faults"))}</h2><div class="flow">${card("rT", t("drn_report"), `${err("text", t("fd_type_again"))}${field("text", t("drn_what"), F.text, t("drn_what_hint"))}<label class="tick"><input type="checkbox" data-serious${F.serious ? " checked" : ""}> <span>${esc(t("drn_serious"))}</span></label><button class="primary" data-act="report" data-saves>${esc(t("save"))}</button>`)}
    <section class="card" aria-label="${esc(t("drn_faults"))}">${mine.map((d) => `<div class="row"><strong>${esc(d.text)}</strong><span>${esc(t(d.released_by ? "drn_f_done" : d.fixed_by ? "drn_f_fixed" : d.grounding ? "drn_grounded" : "drn_f_open"))}</span><span class="sub">${esc(NAME[d.by] ?? "")} · ${esc(C.date(d.t * 1000))}</span></div>`).join("") || `<p class="sub">${esc(t("drn_none"))}</p>`}</section></div>`;
}
function hoursView(): string {
  const who = me(), b = E.logbook(who), pilot = PEOPLE.find((p) => p.id === who)?.role === "pilot", h = E.hours(CRAFT), next = E.due(CRAFT)[0], c = E.certificates.filter((x) => x.person === who).sort((x, y) => (x.ends < y.ends ? 1 : -1))[0], over = pilot ? E.dutyCheck(who, then(), then() + 2 * H, FL) : null;
  const mine = pilot ? card("hT", t("drn_hours"), `<p>${esc(t("drn_flights", { n: num(b.flights) }))}</p><p>${esc(t("drn_air", { n: hm(b.air_s) }))}</p><p>${esc(t("drn_night_is", { n: hm(b.night_s) }))}</p><p>${esc(t("drn_landings"))}: ${esc(num(b.landings))}</p>${b.waiting ? noticeHtml(t, { level: "info", text: t("drn_waiting", { n: num(b.waiting) }) }) : ""}`) : "";
  const rest = pilot ? card("dT", t("drn_rest"), `${!over ? `<p>${esc(t("drn_rest_none"))}</p>` : over.length ? alertNoteHtml(t, { word: "please_check", text: t("drn_b_duty") }) : `<p>${esc(t("drn_rest_ok"))}</p>`}${c ? (c.ends < iso(then()) ? alertNoteHtml(t, { word: "please_check", text: t("drn_b_expired") }) : `<p>${esc(t("drn_cert", { day: new Intl.DateTimeFormat(C.locale(), { dateStyle: "medium", timeZone: "UTC" }).format(new Date(c.ends)) }))}</p>`) : ""}`) : "";
  return `<h2>${esc(t("drn_hours"))}</h2><div class="flow">${mine}${rest}${card("cT", t("drn_craft", { n: E.craft(CRAFT)!.name }), `<p>${esc(t("drn_air", { n: hm(h.airframe_s) }))}</p><p>${esc(t("drn_landings"))}: ${esc(num(h.landings))}</p>${next ? (next.state === "due" ? alertNoteHtml(t, { word: "check_due", text: t("drn_b_inspection") }) : `<p>${esc(t("drn_next", { n: hm(next.left) }))}</p>`) : ""}`)}</div>`;
}
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "motion.drone_pilot", "Drone pilot", { short_side: 390, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the flight, the faults and the hours; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH, step: S.view === "flight" ? undefined : S.view } : null),
    state: S, keys: ["view"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "phone" });
}
function back(): void { F.msg = ""; if (TRAIL?.canBack()) TRAIL.back(); else { S.view = "flight"; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  const turned = DM.touch() ? S.turn ?? "upright" : "upright";      // TURN UPDATE 76.8: the phone is tried both ways
  document.querySelector(".phone")?.setAttribute("data-turn", turned);
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: DM.touch() ? "phone.touch" : "phone.keypad", width: 390, height: 844 })));
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-motion")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${page()}</div>${DSH.overlay()}`; }
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
/** The quiet duress view shows no flight, no place and no hours. */
function page(): string {
  const foot = `<p class="hint">${esc(t("drn_rule"))}</p>${appShortFooter(C)}`;
  if (GATE.limited) return `<h2>${esc(t("drn_flight"))}</h2><p class="sub">${esc(t("drn_none"))}</p>${foot}`;
  return `<div class="tabs" role="group" data-order="fixed" data-why="most_used">${VIEWS.map((v) => `<button class="secondary" data-act="view:${v}" aria-pressed="${S.view === v}">${esc(tab(v))}</button>`).join("")}</div>${S.view === "faults" ? faultsView() : S.view === "hours" ? hoursView() : flightView()}${foot}`;
}
const wholeOf = (x: string): number | null => (/^\d{1,3}$/.test(x.trim()) ? Number(x.trim()) : null);
function up(): void {
  if (zones().answer !== "none_known" && !F.permit.trim()) { warn0("permit", t("drn_permit")); return; }
  if (replan()) return;
  // the flight keeps the manager's reason and who gave permission; a reason from the pilot never stands in for the manager's
  const held = E.before(FL).length > 0; if (held && !F.reason.trim()) { if (boss()) warn0("reason", t("drn_reason")); return; }
  const r = E.start(FL, then(), me(), [F.reason, zones().answer === "none_known" ? "" : F.permit].map((x) => x.trim()).filter(Boolean).join(" · "));
  if (!r.ok) return;
  ALLOWED = zones().zones;
  LOG.emit("TripStarted", { trip_id: FL, unit_id: CRAFT }); wipe(); SENT = false;
}
function extend(): void {
  const n = wholeOf(F.minutes), f = E.flight(FL)!;
  if (!n) { warn0("minutes", t("drn_minutes")); return; }
  const r = E.extend(FL, Math.max(then(), f.deadline) + n * M, F.why, me());
  if (r.ok) wipe(); else if (r.why === "beyond_fuel") warn0("minutes", t("drn_no_battery")); else warn0("why", t("drn_reason"));
}
function savelog(): string {
  const f = E.flight(FL)!, n = wholeOf(F.landings), k = wholeOf(F.night);
  if (!n) return "landings"; if (k === null) return "night";
  const r = E.writeLog(FL, { off_stand: f.off!, take_off: f.off!, landing: f.down!, on_stand: f.down!, landings: n, night_s: k * M }, f.pilot);
  return r.ok ? "" : r.why === "landings" ? "landings" : "night";
}
function act(a: string): void {
  if (GATE.act(a)) return;
  const i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1);
  if (k === "back") { back(); return; }
  if (!GATE.open || GATE.limited) { draw(); return; }
  F.msg = "";
  if (k === "view") { wipe(); S.view = v as View; }
  else if (k === "up") up();
  else if (k === "down") { if (flies() && E.land(FL, Math.max(then(), E.flight(FL)!.off! + 1), me()).ok) wipe(); }   // TripEnded carries the distance, so the cloud writes it; this phone never makes one up
  else if (k === "extend") extend();
  else if (k === "confirm") { if (me() === E.flight(FL)!.pilot) { const bad = savelog(); if (bad) warn0(bad, t(bad === "landings" ? "drn_landings" : "drn_night")); else { E.confirmLog(FL, me()); wipe(); } } }
  else if (k === "again") { fresh(); replan(); }
  else if (k === "report") { const r = E.defect(CRAFT, F.text, F.serious, me()); if (r.ok) wipe(); else warn0("text", t("drn_what")); }
  draw();
}
const STATES = ["lock_screen", "duress", "ready", "in_zone", "no_zones", "old_zones", "no_permission", "no_battery", "grounded", "needs_reason", "flying", "new_zone", "extend_error", "late", "landed", "log_error", "confirmed", "faults", "hours"];
function panel(): void {
  $("#panel").innerHTML = panelHtml(DM.touch() ? ["online", "country", "dark", "lang", "turn"] : ["online", "country", "dark", "lang"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STATES, (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); seed(); S.view = "flight"; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(k === "no_permission" ? "in_zone" : k); S.view = k === "faults" || k === "hours" ? k : "flight";
      if (k === "no_permission") act("up"); if (k === "no_battery") { P.long = 30; replan(); }
      if (k === "extend_error") { F.minutes = "60"; F.why = "x"; act("extend"); F.why = ""; } if (k === "log_error") { F.landings = "0"; act("confirm"); }
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; if (el.dataset["serious"] !== undefined) { F.serious = el.checked; return; } const k = el.dataset["field"], v = plain(el.value).slice(0, 200); if (k === "reason" || k === "permit" || k === "minutes" || k === "why" || k === "landings" || k === "night" || k === "text") F[k] = v; });
  $("#screen").addEventListener("change", (e) => { const el = e.target as HTMLSelectElement, k = el.dataset["pick"]; if (k === "place" || k === "far" || k === "high" || k === "long") { P[k] = Number(el.value); F.msg = ""; replan(); draw(); } });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); draw(); if (c.dataset["ctl"] === "turn") (window as unknown as { __refit: () => void }).__refit(); });
  const typing = (): boolean => /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName ?? "");
  // in the air the minutes left follow the clock, but never while something is being typed
  window.setInterval(() => { S.ticks += 1; let seen = false; LOG.tick(S.online, false, S.ticks, () => { seen = true; }); if (GATE.tick() || ((seen || S.ticks % 25 === 0) && GATE.open && E.flight(FL)?.state === "airborne" && S.view === "flight" && !typing())) draw(); }, 400);
  const base = Number($("#rig").dataset["width"]) || 400;
  (window as unknown as { __refit: () => void }).__refit = () => { const r = $("#rig"); document.documentElement.style.setProperty("--fit", String(Math.min(1, (r.clientWidth - 8) / (S.turn === "sideways" ? 800 : base)))); };
  addEventListener("resize", () => (window as unknown as { __refit: () => void }).__refit());
  (window as unknown as { __refit: () => void }).__refit();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
