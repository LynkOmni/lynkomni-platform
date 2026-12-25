/** LynkSchool staff phone (build section 9B; SCHOOL UPDATE, master blueprint 80.3, 80.6, 80.7 and 80.12, emulator school.staff_phone). A
 *  teacher takes the register, the office checks who may fetch a learner and lets visitors in, a driver ticks learners on and off the
 *  bus, whoever serves meals sees what a learner must not eat, and anyone may start or help with the emergency roll call. The real
 *  engines are ts/src/schoollive.ts and ts/src/schoolcare.ts, so every screen works with no connection. The gate is told only yes or no,
 *  someone not found is shown as not found and never as safe, where a child is is never shown, and no event carries a name. Sample
 *  data only. */
import { alertNoteHtml } from "../../../ts/src/alertcard.js";
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, panelChange, panelHtml, plain, stateButtons } from "../../../ts/src/emulator.js";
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
import { SCHOOL } from "../../../ts/src/school.generated.js";
import { LiveSchool } from "../../../ts/src/schoollive.js";
import type { ScHere, ScRes, ScRole } from "../../../ts/src/schoollive.js";
import { LiveSchoolCare } from "../../../ts/src/schoolcare.js";

declare const DATA: Build;
type View = "home" | "register" | "early" | "visitors" | "roll" | "bus" | "meals";
const S: PanelState & { view: View; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "home", ticks: 0 };
const F: Record<string, string> = {};
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so every tick is theirs. 8642 is the sample duress
 *  PIN: the phone looks the same but shows no learner, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "omar", name: "Omar", role: "staff", pin: "1357", duress: "8642" },
  { person: "tia", name: "Tia", role: "staff", pin: "2468" },
  { person: "dan", name: "Dan", role: "staff", pin: "3690" },
  { person: "ama", name: "Ama", role: "manager", pin: "2580" },
  { person: "gra", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "school-staff-phone", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engines, with a sample school
const ROLE: Record<string, ScRole> = { tia: "teacher", dan: "driver", omar: "office", ama: "head", gra: "owner" };
const PEOPLE = STAFF.staff.map((p) => ({ id: p.person, name: p.name, role: ROLE[p.person]! }));
const now = (): number => Math.floor(Date.now() / 1000), day = (n = 0): string => new Date((now() + n * 86_400) * 1000).toISOString().slice(0, 10);
const me = (): string => GATE.me()?.person ?? "";
let E = new LiveSchool(PEOPLE, () => day(), now), CARE = new LiveSchoolCare(E), CLS = "", TOLD = 0, NOTE: { ok: boolean; text: string; how?: string; gate?: boolean } | null = null, ASK = "";
const nameOf = (id: string): string => E.learner(id)?.name ?? PEOPLE.find((p) => p.id === id)?.name ?? CARE.visits.find((v) => v.id === id)?.name ?? "";
const may = (list: readonly string[]): boolean => E.can(me(), list);
function seed(k = ""): void {
  for (const x of Object.keys(F)) delete F[x];
  NOTE = null; ASK = ""; TOLD = 0;
  E = new LiveSchool(PEOPLE, () => day(), now, () => { TOLD += 1; }); CARE = new LiveSchoolCare(E, () => { TOLD += 1; });
  E.addTerm("ama", t("sch_term_1"), day(-60), day(30)); CLS = E.addClass("omar", "4A", "tia", [{ subject: t("sch_maths"), teacher: "tia" }]).id!;
  const id: Record<string, string> = {};
  for (const [n, g] of [["Zoe", "Nadia"], ["Kai", "Peter"], ["Lea", "Rosa"], ["Max", "Ivan"]] as const) { id[n] = E.enrol("omar", { name: n, adult: false, cls: CLS, since: day(-60) }).id!; E.addGuardian("omar", id[n]!, g, g, ""); }
  E.addGuardian("omar", id["Zoe"]!, "Marc", "Marc", ""); E.limit("ama", id["Zoe"]!, "Marc", "no_contact", "1");
  CARE.agree("Nadia", id["Zoe"]!, "health"); CARE.addNote("ama", { learner: id["Zoe"]!, kind: "allergy", what: t("sch_note_what_eg"), act: t("sch_note_do_eg"), foods: [t("sch_foods_eg")] });
  const r = CARE.addRoute("omar", t("sch_route_eg"), t("sch_stops_eg").split(/[,،、，] */)).id!;
  for (const [n, s, a] of [["Zoe", 0, false], ["Kai", 1, true], ["Lea", 1, false]] as const) { CARE.agree(E.guardians.find((g) => g.learner === id[n])!.person, id[n]!, "bus"); CARE.addRider("omar", r, id[n]!, s, a); }
  F["foods"] = t("sch_foods_eg"); TOLD = 0;
  if (k !== "register" && k !== "home" && k !== "") for (const n of ["Zoe", "Kai", "Lea"]) E.tick("tia", CLS, day(), id[n]!, "present");
  if (k === "absent") E.tick("tia", CLS, day(), id["Max"]!, "absent");
  if (k === "visitors" || k === "roll" || k === "roll_found") { CARE.visitIn("omar", "Lin", "ama"); CARE.staffIn("tia", true); }
  if (k === "roll" || k === "roll_found") { CARE.startRoll("ama"); for (const x of [...CARE.rolls[0]!.list]) if (k === "roll_found" || x.kind === "staff") CARE.found(CARE.rolls[0]!.id, "ama", x.id); }
  if (k === "bus_home" || k === "bus_empty") { const x = CARE.startTrip("dan", r, "home").id!; for (const n of ["Zoe", "Kai"]) CARE.getOn(x, "dan", id[n]!); if (k === "bus_empty") { CARE.getOff(x, "dan", id["Kai"]!); CARE.getOff(x, "dan", id["Zoe"]!, "Nadia"); } }
  F["learner"] = id["Zoe"]!; F["person"] = k === "gate_no" ? "Marc" : "Nadia";
}

// ---- the shell parts on this device (41 B)
const PATH = "/school/staff";
const DOORS: readonly [View, string, readonly string[]][] = [["register", "of_page_sch_register", ["owner", "head", "office", "teacher"]], ["early", "sch_early", ["owner", "head", "office", "teacher"]], ["visitors", "sch_visitors", SCHOOL.care.gate.by],
  ["roll", "sch_roll", SCHOOL.record.roles], ["bus", "of_page_sch_bus", SCHOOL.care.bus.run], ["meals", "ex_cat_meals", SCHOOL.care.meals.serve]];
const doors = () => DOORS.filter(([, , who]) => may(who));
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: document.querySelector("#screen h2")?.textContent?.trim() || t("sample_shop"), path: PATH }),
  entries: (): Entry[] => (GATE.limited ? [] : doors().map(([v, k]): Entry => ({ id: v, kind: "action", title: t(k), act: `view:${v}` }))),
  account: () => sampleAccount(t, GATE.role() || "staff", ["staff", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});
const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
const eg = (x: string): string => t("of_grid_eg", { x });
const field = (id: string, label: string, hint: string): string => `<label class="field" for="${id}"><span>${esc(t(label))}</span><input id="${id}" data-field="${id}" value="${esc(F[id] ?? "")}" placeholder="${esc(eg(hint))}" autocomplete="off"></label>`;
const select = (id: string, label: string, list: readonly (readonly [string, string])[]): string => `<label class="field" for="${id}"><span>${esc(t(label))}</span><select id="${id}" data-field="${id}" data-order="alpha">${list.map(([a, b]) => `<option value="${esc(a)}"${a === (F[id] ?? "") ? " selected" : ""}>${esc(b)}</option>`).join("")}</select></label>`;
const clock = (s: number): string => C.clock(s * 1000);
const WHY: Record<string, string> = { not_allowed: "sch_why_not_allowed", reason_missing: "ct_why_reason", no_school: "sch_closed", may_not_collect: "sch_why_collect", must_not_eat: "sch_why_eat", host: "sch_why_host", someone_on_board: "sch_why_on_board", walk_through: "sch_why_walk", already_running: "sch_why_running", still_missing: "sch_why_missing_people" };
function said(r: ScRes, word = "acl_ok_kept"): boolean { NOTE = r.ok ? { ok: true, text: t(word) } : { ok: false, text: t(WHY[r.why ?? ""] ?? "sd_why_state"), ...(r.why === "not_allowed" ? { how: t("fd_ask_manager") } : {}) }; return r.ok; }
const note = (): string => (NOTE?.gate ? alertNoteHtml(t, { word: "please_check", text: NOTE.text, how: t("sch_gate_no_how") }) : NOTE ? noticeHtml(t, NOTE.ok ? { level: "success", text: NOTE.text } : { level: "warning", text: NOTE.text, how: NOTE.how ?? t("fd_check_retry") }) : "");
const HERE: readonly [ScHere, string][] = [["present", "sch_present"], ["late", "sch_late"], ["absent", "sch_absent"], ["excused", "sch_excused"]];

function homeView(): string {
  const open = E.open(CLS, day()).length, roll = CARE.rolls.find((r) => !r.ended);
  return `<h2>${esc(t("of_page_sch_today"))}</h2>${roll ? alertNoteHtml(t, { word: "urgent", text: t("sch_roll_left", { n: CARE.missing(roll.id).length, all: roll.list.length }), how: t("sch_roll_how") }) : ""}
    ${doors().some(([v]) => v === "register") ? `<p>${esc(t("sch_open", { n: open }))}</p>` : ""}<div class="tiles">${doors().map(([v, k]) => `<button class="secondary" data-act="view:${v}">${esc(t(k))}</button>`).join("")}</div>`;
}
/** One learner a card; a change of a mark already given asks for its reason, and the first mark stays in the record. */
function registerView(): string {
  const s = E.session(CLS, day());
  return `${backLink()}<h2>${esc(t("of_page_sch_register"))} · 4A</h2>${note()}<p>${esc(t("sch_open", { n: E.open(CLS, day()).length }))}</p>
    ${E.roll(CLS).map((l) => { const m = s?.ticks[l.id]?.at(-1)?.mark, on = ASK.startsWith(`${l.id}:`) ? ASK.split(":")[1] : m;
      return `<section class="mcard" aria-labelledby="l${l.id}"><h3 id="l${l.id}" dir="auto">${esc(l.name)}</h3>${m ? "" : `<p class="sub">${esc(t("sch_unmarked"))}</p>`}<div class="marks">${HERE.map(([h, k]) => `<button data-act="mark:${l.id}:${h}" aria-pressed="${on === h}">${esc(t(k))}</button>`).join("")}</div>
        ${ASK.startsWith(`${l.id}:`) ? `${field("reason", "sch_change_why", t("sch_why_eg"))}<button class="primary" data-act="why">${esc(t("acl_save"))}</button>` : ""}</section>`; }).join("")}
    ${E.open(CLS, day()).length ? `<button class="primary" data-act="allhere">${esc(t("sch_all_here"))}</button>` : ""}${TOLD ? `<p class="sub">${esc(t("sch_told", { n: TOLD }))}</p>` : ""}`;
}
const learnerPick = (): string => select("learner", "sch_learner", E.learners.map((l) => [l.id, l.name] as const));
function earlyView(): string {
  return `${backLink()}<h2>${esc(t("sch_early"))}</h2>${note()}${learnerPick()}${field("person", "sch_with_whom", "Nadia")}<button class="primary" data-act="home">${esc(t("sch_gate_go"))}</button>
    ${CARE.gone.length ? `<section class="mcard">${CARE.gone.map((g) => `<div class="row"><strong dir="auto">${esc(nameOf(g.learner))}</strong><span dir="auto">${esc(g.to)} · ${esc(clock(g.t))}</span></div>`).join("")}</section>` : ""}`;
}
function visitorsView(): string {
  const inside = CARE.visits.filter((v) => v.out === null);
  return `${backLink()}<h2>${esc(t("sch_visitors"))}</h2>${note()}${inside.length ? `<section class="mcard">${inside.map((v) => `<div class="row"><strong dir="auto">${esc(v.name)}</strong><span dir="auto">${esc(nameOf(v.host))} · ${esc(clock(v.in))}</span><button class="secondary" data-act="out:${v.id}">${esc(t("sch_gone_out"))}</button></div>`).join("")}</section>` : `<p class="sub">${esc(t("sd_none"))}</p>`}
    ${field("visitor", "sch_visitor", "Lin")}${select("host", "sch_comes_to", PEOPLE.map((p) => [p.id, p.name] as const))}<button class="primary" data-act="in">${esc(t("sch_let_in"))}</button>`;
}
function rollView(): string {
  const r = CARE.rolls.find((x) => !x.ended), last = CARE.rolls.at(-1), miss = r ? r.list.filter((x) => !x.found) : [];
  return `${backLink()}<h2>${esc(t("sch_roll"))}</h2>${note()}${!r ? `${last ? `<p>${esc(t("sch_roll_last", { time: clock(last.t), n: last.list.filter((x) => x.found).length, all: last.list.length }))}</p>` : ""}${may(SCHOOL.care.roll_call.start) ? `<button class="primary" data-act="roll">${esc(t("sch_roll_start"))}</button>` : `<p class="sub">${esc(t("sd_none"))}</p>`}`
    : `${miss.length ? alertNoteHtml(t, { word: "urgent", text: t("sch_roll_left", { n: miss.length, all: r.list.length }), how: t("sch_roll_how") }) : noticeHtml(t, { level: "success", text: t("sch_roll_all", { n: r.list.length }) })}
      ${miss.length ? `<section class="mcard">${miss.map((x) => `<div class="row"><strong dir="auto">${esc(nameOf(x.id))}</strong><span>${esc(t(x.kind === "learner" ? "sch_learner" : x.kind === "staff" ? "role_staff" : "sch_visitor"))}</span><button class="secondary" data-act="seen:${x.id}">${esc(t("sch_seen"))}</button></div>`).join("")}</section>` : ""}
      ${miss.length && may(SCHOOL.record.lead) ? field("words", "sch_roll_words", t("sch_roll_eg")) : ""}${may(miss.length ? SCHOOL.record.lead : SCHOOL.care.roll_call.start) ? `<button class="${miss.length ? "secondary" : "primary"}" data-act="rollend">${esc(t("sch_roll_end"))}</button>` : ""}`}`;
}
/** Who gets on and off. Going home, a learner leaves only with someone who may fetch them, or alone where the guardian agreed. */
function busView(): string {
  const r = CARE.routes[0]!, x = CARE.trips.find((y) => !y.ended), home = x?.way === "home";
  const rider = (y: (typeof r.riders)[number]): string => { const on = x?.on[y.learner], off = x?.off[y.learner], who = [...E.guardians.filter((g) => g.learner === y.learner).map((g) => g.person), ...CARE.collectors.filter((c) => c.learner === y.learner).map((c) => c.person)].filter((p) => CARE.mayCollect(y.learner, p));
    return `<div class="row"><strong dir="auto">${esc(nameOf(y.learner))}</strong><span dir="auto">${esc(r.stops[y.stop]!)}${off ? ` · ${esc(t("sch_off"))} ${esc(clock(off.t))}${off.to ? ` · ${esc(off.to)}` : ""}` : on ? ` · ${esc(t("sch_on"))} ${esc(clock(on.t))}` : ` · ${esc(t("sch_not_on"))}`}</span>
      ${off || !x ? "" : on ? (home && !y.alone ? who.map((p) => `<button class="secondary" data-act="off:${y.learner}:${esc(p)}">${esc(t("sch_tick_off"))} · <span dir="auto">${esc(p)}</span></button>`).join("") : `<button class="secondary" data-act="off:${y.learner}:">${esc(t("sch_tick_off"))}${home ? ` · ${esc(t("sch_alone"))}` : ""}</button>`) : `<button class="secondary" data-act="on:${y.learner}">${esc(t("sch_tick_on"))}</button>`}</div>`; };
  return `${backLink()}<h2 dir="auto">${esc(r.name)}</h2>${note()}${x ? `<p><strong>${esc(t(home ? "sch_way_home" : "sch_way_school"))}</strong> · ${esc(t("sch_on_board", { n: CARE.onBoard(x.id).length }))}</p>` : ""}
    ${x ? `<section class="mcard">${[...r.riders].sort((a, b) => a.stop - b.stop).map(rider).join("")}</section><button class="primary" data-act="busend">${esc(t("sch_bus_empty"))}</button>` : `<div class="stack"><button class="primary" data-act="go:to_school">${esc(t("sch_start_school"))}</button><button class="primary" data-act="go:home">${esc(t("sch_start_home"))}</button></div>`}
    ${TOLD ? `<p class="sub">${esc(t("sch_told", { n: TOLD }))}</p>` : ""}`;
}
const foods = (): string[] => (F["foods"] ?? "").split(/[,;،、，]/).map((x) => x.trim()).filter(Boolean);
/** What a learner must not eat, never why, and never who eats for free. */
function mealsView(): string {
  return `${backLink()}<h2>${esc(t("ex_cat_meals"))} · ${esc(t("ex_meal_lunch"))}</h2>${note()}${field("foods", "sch_on_menu", t("sch_menu_eg"))}<button class="secondary" data-act="menu">${esc(t("acl_save"))}</button><p>${esc(t("sch_served_today", { n: CARE.mealTotals(day(), day()).served }))}</p>
    <section class="mcard">${E.roll(CLS).map((l) => { const c = CARE.counter(l.id, "lunch", foods()); return `<div class="row"><strong dir="auto">${esc(l.name)}</strong>${c.avoid.length ? `<span>${esc(t("sch_must_not"))}: <strong dir="auto">${esc(c.avoid.join(", "))}</strong></span>` : ""}${!c.serve ? `<span>${esc(t("sch_other_meal"))}</span>` : `${c.again ? `<span class="sub">${esc(t("sch_had_one"))}</span>` : ""}<button class="secondary" data-act="serve:${l.id}">${esc(t(c.again ? "sch_serve_again" : "sch_serve"))}</button>`}</div>`; }).join("")}</section>`;
}
const RULE: Partial<Record<View, string>> = { early: "sch_rule_gate", visitors: "sch_rule_gate", roll: "sch_rule_gate", bus: "sch_rule_bus", meals: "sch_rule_meals" };

const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "school.staff_phone", "School staff phone", { short_side: 390, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** A staff phone has a touch screen or a keypad with no touch (catalog/devices.v1.json: the staff phone); the panel chooses. */
const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
function draw(): void { if (!CLS) return; drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the day and each task; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: "home", path: PATH, step: S.view === "home" ? undefined : S.view } : null),
    state: S, keys: ["view"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "phone" });
}
function back(): void { NOTE = null; ASK = ""; if (TRAIL?.canBack()) TRAIL.back(); else { S.view = "home"; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  const turned = DM.touch() ? S.turn ?? "upright" : "upright";      // TURN UPDATE 76.8: the phone is tried both ways
  document.querySelector(".phone")?.setAttribute("data-turn", turned);
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: DM.touch() ? "phone.touch" : "phone.keypad", width: 390, height: 844 })));
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-school")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures); el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${body()}</div>${DSH.overlay()}`; }
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function body(): string {
  if (GATE.limited) return `<p class="sub">${esc(t("sd_none"))}</p>`;
  const ok = S.view === "home" || doors().some(([v]) => v === S.view); if (!ok) S.view = "home";
  const page = S.view === "register" ? registerView() : S.view === "early" ? earlyView() : S.view === "visitors" ? visitorsView() : S.view === "roll" ? rollView() : S.view === "bus" ? busView() : S.view === "meals" ? mealsView() : homeView(), rule = RULE[S.view];
  return `${page}${rule ? `<p class="sub">${esc(t(rule))}</p>` : ""}`;
}
/** Events say what was done with references only: never a name, a reason, a health note or a place. */
const wrote = (type: string, payload: Record<string, unknown>): void => { LOG.emit(type, payload); };
function mark(learner: string, m: ScHere, why = ""): void {
  const r = E.tick(me(), CLS, day(), learner, m, why);
  if (r.why === "reason_missing") { ASK = `${learner}:${m}`; NOTE = why === "" && F["asked"] !== ASK ? null : { ok: false, text: t("ct_why_reason") }; F["asked"] = ASK; return; }
  ASK = ""; F["reason"] = ""; F["asked"] = ""; if (said(r)) wrote("RegisterMarked", { class: CLS, learner, mark: m });
}
function act(a: string): void {
  if (GATE.act(a)) return;
  const [k = "", v = "", x = ""] = a.split(":"), trip = CARE.trips.find((y) => !y.ended)?.id ?? "", roll = CARE.rolls.find((y) => !y.ended)?.id ?? "";
  if (k === "back") { back(); return; }
  if (!GATE.open || GATE.limited) { draw(); return; }
  if (k !== "why" && k !== "mark") ASK = "";
  if (k === "view") { NOTE = null; S.view = v as View; }
  else if (k === "mark") mark(v, x as ScHere);
  else if (k === "why") { const [l = "", m = ""] = ASK.split(":"); if ((F["reason"] ?? "").trim()) mark(l, m as ScHere, F["reason"]); else NOTE = { ok: false, text: t("ct_why_reason") }; }
  else if (k === "allhere") { for (const l of E.open(CLS, day())) if (!said(E.tick(me(), CLS, day(), l, "present"))) break; wrote("RegisterMarked", { class: CLS, mark: "present" }); }
  else if (k === "home") { const l = F["learner"] ?? "", p = (F["person"] ?? "").trim(), r = CARE.goHome(me(), l, p); NOTE = r.ok ? { ok: true, text: t("sch_gate_yes", { name: nameOf(l) }) } : { ok: false, text: t("sch_gate_no", { name: nameOf(l) }), gate: true }; if (r.ok) wrote("LearnerLeftEarly", { learner: l }); }
  else if (k === "in") { if (said(CARE.visitIn(me(), F["visitor"] ?? "", F["host"] || PEOPLE[0]!.id))) { F["visitor"] = ""; wrote("VisitorArrived", {}); } }
  else if (k === "out") { if (said(CARE.visitOut(me(), v))) wrote("VisitorLeft", {}); }
  else if (k === "roll") { if (said(CARE.startRoll(me()))) { NOTE = null; wrote("RollCallStarted", { people: CARE.rolls.at(-1)!.list.length }); } }
  else if (k === "seen") { NOTE = null; if (CARE.found(roll, me(), v).ok) wrote("RollCallTicked", { left: CARE.missing(roll).length }); }
  else if (k === "rollend") { if (said(CARE.endRoll(roll, me(), F["words"] ?? ""))) { F["words"] = ""; wrote("RollCallEnded", {}); } }
  else if (k === "go") { if (said(CARE.startTrip(me(), CARE.routes[0]!.id, v as "home" | "to_school"))) { NOTE = null; wrote("BusTripStarted", { way: v }); } }
  else if (k === "on") { if (said(CARE.getOn(trip, me(), v))) wrote("BusBoarded", { learner: v }); }
  else if (k === "off") { if (said(CARE.getOff(trip, me(), v, x))) wrote("BusLeft", { learner: v }); }
  else if (k === "busend") { if (said(CARE.endTrip(trip, me(), true), "sch_trip_done")) wrote("BusTripEnded", {}); }
  else if (k === "serve") { if (said(CARE.serve(me(), v, "lunch", foods()), "sch_served")) wrote("MealServed", { learner: v }); }
  draw();
}
const STATES = ["lock_screen", "duress", "home", "register", "absent", "early", "gate_no", "visitors", "roll", "roll_found", "bus", "bus_home", "bus_empty", "meals"];
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STATES, (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); seed(); S.view = "home"; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(k); S.view = k === "absent" ? "register" : k === "gate_no" ? "early" : k.startsWith("roll") ? "roll" : k.startsWith("bus") ? "bus" : k as View; if (k === "gate_no") { act("home"); return; } draw(); }); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  const typed = (e: Event): void => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const k = el.dataset["field"]; if (k) F[k] = plain(el.value).slice(0, 200); };
  document.addEventListener("input", typed); document.addEventListener("change", typed);
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); draw(); if (c.dataset["ctl"] === "turn") (window as unknown as { __refit: () => void }).__refit(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (GATE.tick()) draw(); }, 400);
  const base = Number($("#rig").dataset["width"]) || 400;
  (window as unknown as { __refit: () => void }).__refit = () => { const r = $("#rig"); document.documentElement.style.setProperty("--fit", String(Math.min(1, (r.clientWidth - 8) / (S.turn === "sideways" ? 800 : base)))); };
  addEventListener("resize", () => (window as unknown as { __refit: () => void }).__refit());
  (window as unknown as { __refit: () => void }).__refit();
}
void fitToWidth;
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
