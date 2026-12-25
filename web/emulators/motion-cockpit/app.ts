/** LynkMotion Air cockpit (build section 7B; LOCATION UPDATE, master blueprint section 91, emulator motion.cockpit): the pilot's tablet.
 *  What stands against leaving, one press for each step of the flight, the time on the ground everybody waits for, the flight log drafted
 *  from those presses, faults and the pilot's own hours. The real engine is ts/src/airlive.ts LiveAir and it works with no connection. A
 *  serious fault keeps the flight from being started here; the rest needs a reason from a manager, never from the pilot whose flight it
 *  is. A log is confirmed only by its pilot and never changed: a correction is a new version with its reason. It is advisory: it never
 *  navigates and never says that a flight is allowed or safe. No place is ever in an event. Sample data only. */
import { alertNoteHtml } from "../../../ts/src/alertcard.js";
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
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { FLIGHTS } from "../../../ts/src/flights.generated.js";
import { LiveAir } from "../../../ts/src/airlive.js";
import type { AvBlock, AvTimes } from "../../../ts/src/airlive.js";

declare const DATA: Build & { brand: { body: string } };
type View = "flight" | "faults" | "hours";
const VIEWS: readonly View[] = ["flight", "faults", "hours"];
const S: PanelState & { view: View; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "flight", ticks: 0 };
/** The four steps as the pilot pressed them; the log is drafted from these. */
type Step = "off_stand" | "take_off" | "landing" | "on_stand";
const STEPS: readonly Step[] = ["off_stand", "take_off", "landing", "on_stand"];
const F = { reason: "", minutes: "", why: "", landings: "1", night: "0", text: "", serious: false, fixing: false, msg: "", at: "", times: {} as Partial<Record<Step, number>> };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so a log is really its pilot's. 8642 is the sample
 *  duress PIN: the tablet looks the same but shows no flight, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "pil", name: "Paul", role: "staff", pin: "1357", duress: "8642" },
  { person: "pi2", name: "Marie", role: "staff", pin: "3690" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "motion-cockpit", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engine, with a sample aircraft
const M = 60, H = 3_600, D = 86_400;
const PEOPLE = [{ id: "pil", role: "pilot" }, { id: "pi2", role: "pilot" }, { id: "m1", role: "manager" }, { id: "o1", role: "owner" }, { id: "eng", role: "engineer" }];
const NAME: Record<string, string> = { ...Object.fromEntries(STAFF.staff.map((p) => [p.person, p.name])), eng: "David" };
let AGO = 0; const now = (): number => Math.floor(Date.now() / 1000), then = (): number => now() - AGO;
const me = (): string => GATE.me()?.person ?? "";
const boss = (): boolean => me() === "m1" || me() === "o1";
let E = new LiveAir(PEOPLE, then), CRAFT = "", FL = "", LOGGED: Partial<Record<Step, number>> = {};
function clear(): void { Object.assign(F, { reason: "", minutes: "", why: "", landings: "1", night: "0", text: "", serious: false, fixing: false, msg: "", at: "", times: {} }); }
const iso = (s: number): string => new Date(s * 1000).toISOString().slice(0, 10);
function seed(k = ""): void {
  AGO = 0; clear(); LOGGED = {}; E = new LiveAir(PEOPLE, then);
  const n0 = now(), a = t("cpt_field", { n: 1 }), b = t("cpt_field", { n: 2 }), held = k === "needs_reason";
  CRAFT = E.addCraft({ name: "1", kind: "aircraft", airframe_s: 1_204 * H, landings: 1_890, engines: [402 * H], needs: ["medical"], by: "o1" }).id!;
  E.addCertificate("pil", "medical", iso(n0 + (held ? -2 : 140) * D), "m1"); E.addCertificate("pi2", "medical", iso(n0 + 60 * D), "m1");
  E.setDutyRule({ flight_s: 8 * H, duty_s: 13 * H, rest_s: 10 * H, source: "sample", by: "o1" });
  E.addInspection({ craft: CRAFT, name: "1", measure: "airframe_seconds", every: 50 * H, by: "m1" });
  // five earlier flights between the same two places, so the arrival time comes from the aircraft's own flights
  for (let i = 5; i > 0; i--) {
    const off = n0 - i * D - 5 * H, air = 68 * M + i * M; AGO = i * D; const id = E.plan({ craft: CRAFT, ref: `A-${20 - i}`, pilot: "pil", from: a, to: b, leave: off, deadline: off + 2 * H, endurance_s: 5 * H, souls: 3, by: "m1" }).id!;
    E.start(id, off, "m1", "x"); E.land(id, off + air, "pil"); E.writeLog(id, { off_stand: off - 6 * M, take_off: off, landing: off + air, on_stand: off + air + 5 * M, landings: 1, night_s: 0 }, "pil"); if (i > 1) E.confirmLog(id, "pil");
  }
  AGO = 0;
  const flown = ["flying", "late", "landed", "log", "confirmed", "correct", "extend_error"].includes(k), off = k === "late" ? n0 - 2 * H - 10 * M : flown ? n0 - 50 * M : n0 + 20 * M;
  AGO = flown ? 3 * H : 0; FL = E.plan({ craft: CRAFT, ref: "A-20", pilot: "pil", from: a, to: b, leave: off, deadline: off + 2 * H, endurance_s: 4 * H, souls: 3, by: "m1" }).id!; AGO = 0;
  AGO = 2 * D; const tyre = E.defect(CRAFT, t("cpt_what_hint"), k === "grounded", "pi2").id!; AGO = 0;
  if (k !== "grounded" && k !== "faults") { E.fix(tyre, "x", "eng"); E.release(tyre, "m1"); } else if (k === "faults") E.fix(tyre, "x", "eng");
  if (k === "taxi") LOGGED = { off_stand: n0 - 4 * M };
  if (flown) { LOGGED = { off_stand: off - 7 * M, take_off: off }; E.start(FL, off, "m1", "x"); }
  if (["landed", "log", "confirmed", "correct"].includes(k)) { E.land(FL, n0 - 6 * M, "pil"); LOGGED.landing = n0 - 6 * M; }
  if (["log", "confirmed", "correct"].includes(k)) { LOGGED.on_stand = n0 - M; if (k !== "log") { E.writeLog(FL, { ...LOGGED as Record<Step, number>, landings: 1, night_s: 0 }, "pil"); E.confirmLog(FL, "pil"); } }
}
const clock = (s: number): string => C.clock(s * 1000);
const num = (n: number): string => new Intl.NumberFormat(C.locale(), { maximumFractionDigits: 1 }).format(n);
/** Hours and minutes as pilots write them, 1:25. */
const hm = (s: number): string => `${num(Math.floor(s / H))}:${new Intl.NumberFormat(C.locale(), { minimumIntegerDigits: 2 }).format(Math.floor((s % H) / M))}`;
const PATH = "/motion/air/cockpit";

// ---- the shell parts on this device (41 B)
const tab = (v: View): string => (v === "flight" ? t("cpt_flight", { ref: E.flight(FL)?.ref ?? "" }) : t(v === "faults" ? "cpt_faults" : "cpt_hours"));
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: document.querySelector("#screen h2")?.textContent?.trim() || t("sample_shop"), path: PATH }),
  entries: (): Entry[] => (GATE.limited ? [] : VIEWS.map((v): Entry => ({ id: v, kind: "action", title: tab(v), act: `view:${v}` }))),
  account: () => sampleAccount(t, GATE.role() || "staff", ["staff", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});
const field = (id: string, label: string, val: string, hint: string, extra = ""): string => `<label class="field" for="${id}"><span>${esc(label)}</span><input id="${id}" data-field="${id}" value="${esc(val)}" placeholder="${esc(hint)}" autocomplete="off"${extra}></label>`;
const err = (at: string, how: string): string => (F.msg && F.at === at ? noticeHtml(t, { level: "error", text: F.msg, field: at, how }) : "");
const warn0 = (at: string, msg: string): void => { F.at = at; F.msg = msg; };
const card = (id: string, title: string, body: string): string => `<section class="card" aria-labelledby="${id}"><h3 id="${id}">${esc(title)}</h3>${body}</section>`;
const NUMBERS = ' inputmode="numeric"';

const blockWord = (b: AvBlock): string => t(b === "grounding_defect" ? "cpt_b_grounded" : b === "inspection_due" ? "cpt_b_inspection" : b === "certificate_expired" ? "cpt_b_expired" : b === "certificate_missing" ? "cpt_b_missing" : "cpt_b_duty");
const stepWord = (s: Step): string => t(s === "off_stand" ? "cpt_off" : s === "take_off" ? "cpt_up" : s === "landing" ? "cpt_down" : "cpt_on");
const flies = (): boolean => me() === E.flight(FL)!.pilot || boss();
/** Take-off was pressed with no connection and has not reached the cloud: nobody on the ground watches this flight yet, and the screen says so. */
const untold = (): boolean => !S.online && LOG.events.some((e) => e.type === "TripStarted" && (e.payload as { trip_id?: string }).trip_id === FL && e.sync !== "accepted");
/** The steps with their times; the next one is one large press. */
function stepsCard(): string {
  const f = E.flight(FL)!, blocks = f.state === "planned" ? E.before(FL) : [], next = STEPS.find((s) => LOGGED[s] === undefined), grounded = blocks.includes("grounding_defect"), held = next === "take_off" && blocks.length > 0 && !boss();
  return card("sT", t("cpt_steps"), `<ol class="steps">${STEPS.map((s) => `<li><span>${esc(stepWord(s))}</span><strong>${LOGGED[s] === undefined ? "" : esc(clock(LOGGED[s]!))}</strong></li>`).join("")}</ol>
    ${next && !grounded && flies() ? `${next === "take_off" && blocks.length && boss() ? `${err("reason", t("cpt_reason_hint"))}${field("reason", t("cpt_reason"), F.reason, t("cpt_reason_hint"))}` : ""}<div class="acts"><button class="primary go" data-act="step"${held ? " disabled" : ""}>${esc(stepWord(next))}</button></div>` : ""}<p class="sub">${esc(t("cpt_press"))}</p>`);
}
function flightView(): string {
  const f = E.flight(FL)!, a = E.arrival(FL), late = f.state === "airborne" && then() > f.deadline, out = (f.off ?? f.leave) + f.endurance_s;
  const state = t(f.state === "planned" ? "cpt_planned" : f.state === "airborne" ? "cpt_flying" : "cpt_landed");
  const head = `<h2>${esc(tab("flight"))}</h2><p>${esc(t("cpt_craft", { n: E.craft(f.craft)!.name }))} · ${esc(t("cpt_way", { a: f.from, b: f.to }))} · <strong>${esc(state)}</strong></p>`;
  if (f.state === "landed" && LOGGED.on_stand !== undefined) return `${head}${logCard()}`;
  const blocks = f.state === "planned" ? E.before(FL) : [];
  const checks = f.state === "planned" ? card("bT", t("cpt_before"), `${blocks.map((b) => alertNoteHtml(t, { word: "please_check", text: blockWord(b) })).join("") || `<p>${esc(t("cpt_b_none"))}</p>`}${blocks.length && !blocks.includes("grounding_defect") && !boss() ? `<p>${esc(t("cpt_ask"))}</p>` : ""}`) : "";
  const facts = f.state === "landed" ? "" : card("tT", state, `${late ? alertNoteHtml(t, { word: "overdue", text: t(untold() ? "cpt_offline" : "cpt_late"), how: t("cpt_late_how") }) : untold() ? noticeHtml(t, { level: "warning", text: t("cpt_offline") }) : ""}${a && a.at > then() && !late ? `<p>${esc(t("cpt_eta", { time: clock(a.at) }))}</p>${a.source === "own_flights" ? `<p class="sub">${esc(t("cpt_eta_from", { n: num(a.flights) }))}</p>` : ""}` : ""}<p>${esc(t("cpt_land_by", { time: clock(f.deadline) }))}</p><p>${esc(t("cpt_fuel", { time: clock(out) }))}</p><p>${esc(t("cpt_souls", { n: num(f.souls) }))}</p>`);
  const more = f.state === "airborne" && flies() ? card("mT", t("cpt_more"), `${err("minutes", t("cpt_whole"))}<div class="pair">${field("minutes", t("cpt_minutes"), F.minutes, "30", NUMBERS)}${field("why", t("cpt_reason"), F.why, t("cpt_why_hint"))}</div>${err("why", t("cpt_why_hint"))}<div class="acts"><button class="secondary" data-act="extend">${esc(t("cpt_more"))}</button></div>`) : "";
  return `${head}${late ? facts : ""}<div class="flow">${stepsCard()}${checks}${late ? "" : facts}${more}</div>`;
}
/** The flight log: drafted from the presses, saved, then confirmed by its pilot; a correction is a new version with its reason. */
function logCard(): string {
  const l = E.current(FL), pilot = me() === E.flight(FL)!.pilot, edit = F.fixing || !l;
  if (!edit) return card("lT", `${t("cpt_log")} · ${t("cpt_version", { n: num(l!.version) })}`, `<ol class="steps">${STEPS.map((s) => `<li><span>${esc(stepWord(s))}</span><strong>${esc(clock(l![s]))}</strong></li>`).join("")}</ol><p>${esc(t("cpt_block", { n: hm(l!.block_s) }))}</p><p>${esc(t("cpt_air", { n: hm(l!.air_s) }))}</p><p>${esc(t("cpt_landings"))}: ${esc(num(l!.landings))}</p><p>${esc(t("cpt_night_is", { n: hm(l!.night_s) }))}</p>${l!.reason ? `<p class="sub">${esc(NAME[l!.by] ?? "")}: ${esc(l!.reason)}</p>` : ""}
    ${l!.confirmed ? noticeHtml(t, { level: "success", text: t("cpt_confirmed") }) : ""}<div class="acts">${l!.confirmed ? "" : pilot ? `<button class="primary" data-act="confirm">${esc(t("cpt_confirm"))}</button>` : ""}${flies() ? `<button class="secondary" data-act="fixlog">${esc(t("cpt_correct"))}</button>` : ""}</div>${l!.confirmed || pilot ? "" : `<p class="sub">${esc(t("cpt_only"))}</p>`}`);
  const at = (s: Step): number => F.times[s] ?? l?.[s] ?? LOGGED[s]!;
  return card("lT", t("cpt_log"), `${err("times", t("fd_type_again"))}<ol class="steps">${STEPS.map((s) => `<li><span>${esc(stepWord(s))}</span><span class="nudge"><button class="secondary" data-act="nudge:${s}:-1" aria-label="${esc(`${stepWord(s)}: ${t("cpt_earlier")}`)}">−</button><strong>${esc(clock(at(s)))}</strong><button class="secondary" data-act="nudge:${s}:1" aria-label="${esc(`${stepWord(s)}: ${t("cpt_later")}`)}">+</button></span></li>`).join("")}</ol>
    ${err("landings", t("cpt_whole"))}<div class="pair">${field("landings", t("cpt_landings"), F.landings, "1", NUMBERS)}${field("night", t("cpt_night"), F.night, "0", NUMBERS)}</div>${l ? `${err("why", t("cpt_fix_hint"))}${field("why", t("cpt_reason"), F.why, t("cpt_fix_hint"))}` : ""}<div class="acts"><button class="primary" data-act="savelog">${esc(t("save"))}</button></div>`);
}
function faultsView(): string {
  const mine = E.defects.filter((d) => d.craft === CRAFT).slice().reverse(), day = (s: number): string => C.date(s * 1000);
  return `<h2>${esc(t("cpt_faults"))}</h2><div class="pair">${card("rT", t("cpt_report"), `${err("text", t("fd_type_again"))}${field("text", t("cpt_what"), F.text, t("cpt_what_hint"))}<label class="tick"><input type="checkbox" data-serious${F.serious ? " checked" : ""}> <span>${esc(t("cpt_serious"))}</span></label><div class="acts"><button class="primary" data-act="report">${esc(t("save"))}</button></div>`)}
    <section class="card" aria-label="${esc(t("cpt_faults"))}">${mine.map((d) => `<div class="row"><div><strong>${esc(d.text)}</strong><span>${esc(t(d.released_by ? "cpt_f_done" : d.fixed_by ? "cpt_f_fixed" : d.grounding ? "cpt_b_grounded" : "cpt_f_open"))}</span><span class="sub">${esc(NAME[d.by] ?? "")} · ${esc(day(d.t))}</span></div></div>`).join("") || `<p class="sub">${esc(t("cpt_none"))}</p>`}</section></div>`;
}
function hoursView(): string {
  const who = me(), b = E.logbook(who), pilot = PEOPLE.find((p) => p.id === who)?.role === "pilot", h = E.hours(CRAFT), next = E.due(CRAFT)[0], c = E.certificates.filter((x) => x.person === who).sort((x, y) => (x.ends < y.ends ? 1 : -1))[0], over = pilot ? E.dutyCheck(who, then(), then() + 2 * H) : null;
  const mine = pilot ? card("hT", t("cpt_hours"), `<p>${esc(t("cpt_flights", { n: num(b.flights) }))}</p><p>${esc(t("cpt_block", { n: hm(b.block_s) }))}</p><p>${esc(t("cpt_air", { n: hm(b.air_s) }))}</p><p>${esc(t("cpt_night_is", { n: hm(b.night_s) }))}</p><p>${esc(t("cpt_landings"))}: ${esc(num(b.landings))}</p>${b.waiting ? noticeHtml(t, { level: "info", text: t("cpt_waiting", { n: num(b.waiting) }) }) : ""}`) : "";
  const rest = pilot ? card("dT", t("cpt_rest"), `${!over ? `<p>${esc(t("cpt_rest_none"))}</p>` : over.length ? alertNoteHtml(t, { word: "please_check", text: t("cpt_b_duty") }) : `<p>${esc(t("cpt_rest_ok"))}</p>`}${c ? (c.ends < iso(then()) ? alertNoteHtml(t, { word: "please_check", text: t("cpt_b_expired") }) : `<p>${esc(t("cpt_cert", { day: new Intl.DateTimeFormat(C.locale(), { dateStyle: "medium", timeZone: "UTC" }).format(new Date(c.ends)) }))}</p>`) : ""}`) : "";
  return `<h2>${esc(t("cpt_hours"))}</h2><div class="flow">${mine}${rest}${card("cT", t("cpt_craft", { n: E.craft(CRAFT)!.name }), `<p>${esc(t("cpt_air", { n: hm(h.airframe_s) }))}</p><p>${esc(t("cpt_landings"))}: ${esc(num(h.landings))}</p>${next ? (next.state === "due" ? alertNoteHtml(t, { word: "check_due", text: t("cpt_b_inspection") }) : `<p>${esc(t("cpt_next", { n: hm(next.left) }))}</p>`) : ""}`)}</div>`;
}
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "motion.cockpit", "Cockpit", { short_side: 768, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
/** Back and Forward (NAVIGATION UPDATE 102): the flight, the faults and the hours; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH, step: S.view === "flight" ? undefined : S.view } : null),
    state: S, keys: ["view"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function back(): void { F.msg = ""; if (TRAIL?.canBack()) TRAIL.back(); else { S.view = "flight"; draw(); } }
function draw(): void {
  if (!FL) return;
  const el = $("#screen"); DEV.draw(el);
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-motion")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    const tabs = GATE.limited ? "" : `<div class="acts" role="group" data-order="fixed" data-why="most_used">${VIEWS.map((v) => `<button class="secondary" data-act="view:${v}" aria-pressed="${S.view === v}">${esc(tab(v))}</button>`).join("")}</div>`;
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${GATE.limited ? `<p class="sub">${esc(t("cpt_none"))}</p>` : `${tabs}${S.view === "faults" ? faultsView() : S.view === "hours" ? hoursView() : flightView()}`}<p class="sub">${esc(t("cpt_rule"))}</p></div>${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
  KW.after(el); wireNotices(el);
  if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen();
}
const wholeOf = (x: string): number | null => (/^\d{1,3}$/.test(x.trim()) ? Number(x.trim()) : null);
function step(): void {
  const s = STEPS.find((x) => LOGGED[x] === undefined), n = then(); if (!s || !flies()) return;
  if (s === "take_off") { const r = E.start(FL, n, me(), F.reason); if (!r.ok) { if (r.why === "needs_operator_reason") warn0("reason", t("cpt_reason")); return; } LOG.emit("TripStarted", { trip_id: FL, unit_id: CRAFT }); }
  else if (s === "landing") { if (!E.land(FL, n, me()).ok) return; }   // TripEnded carries the distance, so the cloud writes it from the positions; this tablet never makes one up
  else if (s === "off_stand" && E.before(FL).includes("grounding_defect")) return;
  clear(); LOGGED[s] = n;
}
function extend(): void {
  const n = wholeOf(F.minutes), f = E.flight(FL)!;
  if (!n) { warn0("minutes", t("cpt_minutes")); return; }
  const r = E.extend(FL, Math.max(then(), f.deadline) + n * M, F.why, me());
  if (!r.ok) { if (r.why === "beyond_fuel") warn0("minutes", t("cpt_no_fuel")); else warn0("why", t("cpt_reason")); return; }
  clear();
}
function saveLog(): void {
  const l = E.current(FL), at = (s: Step): number => F.times[s] ?? l?.[s] ?? LOGGED[s]!, n = wholeOf(F.landings), k = wholeOf(F.night);
  if (n === null || k === null) { warn0("landings", t(n === null ? "cpt_landings" : "cpt_night")); return; }
  const x: AvTimes = { off_stand: at("off_stand"), take_off: at("take_off"), landing: at("landing"), on_stand: at("on_stand"), landings: n, night_s: k * M }, r = E.writeLog(FL, x, me(), F.why);
  if (!r.ok) { if (r.why === "reason_missing") warn0("why", t("cpt_reason")); else if (r.why === "landings" || r.why === "night") warn0("landings", t(r.why === "night" ? "cpt_night" : "cpt_landings")); else warn0("times", t("cpt_order")); return; }
  clear();
}
function act(a: string): void {
  if (GATE.act(a)) return;
  const [k = "", v = "", x = ""] = a.split(":");
  if (k === "back") { back(); return; }
  if (!GATE.open || GATE.limited) { draw(); return; }
  if (k === "view") { clear(); S.view = v as View; }
  else if (k === "step") step();
  else if (k === "extend") extend();
  else if (k === "nudge") { const s = v as Step, l = E.current(FL); F.times[s] = (F.times[s] ?? l?.[s] ?? LOGGED[s]!) + Number(x) * M; }
  else if (k === "savelog") saveLog();
  else if (k === "fixlog") { const l = E.current(FL)!; clear(); F.fixing = true; F.landings = String(l.landings); F.night = String(Math.floor(l.night_s / M)); }
  else if (k === "confirm") E.confirmLog(FL, me());
  else if (k === "report") { const r = E.defect(CRAFT, F.text, F.serious, me()); if (r.ok) clear(); else warn0("text", t("cpt_what")); }
  draw();
}
const STATES = ["lock_screen", "duress", "ready", "grounded", "needs_reason", "taxi", "flying", "extend_error", "late", "landed", "log", "confirmed", "correct", "faults", "hours"];
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STATES, (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); seed(); S.view = "flight"; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(k); S.view = k === "faults" || k === "hours" ? k : "flight"; if (k === "extend_error") { F.minutes = "200"; F.why = "x"; act("extend"); F.why = ""; } if (k === "correct") act("fixlog"); draw(); }); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; if (el.dataset["serious"] !== undefined) { F.serious = el.checked; return; } const k = el.dataset["field"], v = plain(el.value).slice(0, 200); if (k === "reason" || k === "minutes" || k === "why" || k === "landings" || k === "night" || k === "text") F[k] = v; });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (GATE.tick()) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
