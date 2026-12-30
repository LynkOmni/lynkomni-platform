/** LynkProperty caretaker phone (build section 9B; SIX SERVICES UPDATE, emulator property.care_phone). Repairs with danger first, a time
 *  the tenant said yes to, what was done and what it cost, meters, keys, looking round a home and getting an empty home ready. The real
 *  engine is ts/src/propertycare.ts, so every screen works with no connection; what was written goes up when there is one. Nobody goes
 *  into a home without the tenant's yes unless it is urgent, whoever cleaned or repaired a home never checks it, rent and deposits are
 *  never shown here, and no event carries a name. Sample data only. */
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
import { PROPERTY } from "../../../ts/src/property.generated.js";
import { LiveProperty, letAdd, letMonths } from "../../../ts/src/propertylive.js";
import type { LetRes, LetTerms } from "../../../ts/src/propertylive.js";
import { LiveUpkeep } from "../../../ts/src/propertycare.js";
import type { LcItem, LcJob, LcKind } from "../../../ts/src/propertycare.js";

declare const DATA: Build;
type View = "home" | "jobs" | "job" | "look" | "meters" | "keys" | "ready";
const S: PanelState & { view: View; ticks: number; job: string } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "home", ticks: 0, job: "" };
const F: Record<string, string> = {};
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so every tick is theirs. 8642 is the sample duress
 *  PIN: the phone looks the same but shows no home, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "cal", name: "Cal", role: "staff", pin: "1357", duress: "8642" },
  { person: "ida", name: "Ida", role: "staff", pin: "2468" },
  { person: "mia", name: "Mia", role: "manager", pin: "2580" },
  { person: "gra", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "property-care-phone", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engine, with a sample building
const PEOPLE = STAFF.staff.map((p) => ({ id: p.person, name: p.name, role: p.role === "staff" ? "caretaker" as const : p.role as "manager" | "owner" }));
const now = (): number => Math.floor(Date.now() / 1000), day = (n = 0): string => new Date((now() + n * 86_400) * 1000).toISOString().slice(0, 10);
const me = (): string => GATE.me()?.person ?? "";
let CDAY = "", LETS = new LiveProperty([], () => CDAY), CARE = new LiveUpkeep(LETS, now), ITEMS: LcItem[] = [], NOTE: { ok: boolean; text: string; how?: string } | null = null, SEEDED = false;
const unitName = (id: string | null): string => (id ? LETS.unit(id)?.name ?? "" : t("prp_shared_area"));
function seed(k = ""): void {
  for (const x of Object.keys(F)) delete F[x];
  NOTE = null; ITEMS = []; SEEDED = true; CDAY = day(); LETS = new LiveProperty([...PEOPLE, { id: "leo", name: "Leo", role: "letting" }], () => CDAY); CARE = new LiveUpkeep(LETS, now);
  const start = letMonths(`${CDAY.slice(0, 7)}-01`, -3), end = CDAY; CDAY = start;
  const place = LETS.addPlace("mia", { name: "River House", kind: "building", currency: C.pack().currency, country: S.country || "XX", owners: [{ owner: "Ann", bp: 10_000 }], from: start, cost_limit: 20_000 }).id!;
  const u = ["A1", "A2", "A3"].map((name) => LETS.addUnit("mia", { place, name, kind: "home", area: 5200 }).id!) as [string, string, string];
  const d = (unit: string, who: string, to: string | null): LetTerms => ({ unit, tenants: [who], kind: "home", from: start, to, rent: 90_000, every: "month", align: "calendar", due_in: 4, extras: [], steps: [], free: [], deposit: 0, notice_days: 30, rise: null, late: null, words: "Sample" });
  for (const x of [d(u[0], "Nadia", null), d(u[1], "Tom", null), d(u[2], "Karl", letAdd(end, -3))]) { const id = LETS.write("leo", x).id!; LETS.agree(id, "mia"); LETS.sign(id, x.tenants[0]!, LETS.hash(LETS.lease(id)!)); }
  const water = CARE.addMeter("cal", { place, units: [u[0]], kind: "water" }).id!; CARE.addMeter("cal", { place, units: [u[0], u[1]], kind: "power" }); CARE.read(water, "cal", start, 120_000);
  for (const x of u) CARE.addKey("cal", x, unitName(x)); CARE.addKey("cal", u[0], t("cph_roof_key")); CARE.keyOut(CARE.keys[2]!.id, "cal", "Pia"); CDAY = end;
  CARE.startReady("cal", u[2]); CARE.step("cal", u[2], "empty"); if (k === "ready_check") { CARE.step("cal", u[2], "repaired"); CARE.step("cal", u[2], "cleaned"); }
  const tap = CARE.report("Nadia", { place, unit: u[0], kind: "plumbing", what: t("prp_tap_drips"), t: now() - 7200, entry: t("prp_dk_entry_eg") }).id!; CARE.report("Tom", { place, kind: "shared_area", what: t("prp_lamp_on_stairs"), t: now() - 3600 });
  if (k !== "calm") CARE.report("Tom", { place, unit: u[1], kind: "flood", what: t("prp_water_under_sink"), t: now() - 600 });
  S.job = tap; if (k === "job_wait" || k === "job_yes" || k === "job_no_yes") { CARE.give(tap, "cal", "cal"); const at = (Math.floor(now() / 86_400) + 1) * 86_400 + 36_000; CARE.visit(tap, "cal", at, at + 7200); if (k === "job_yes") CARE.sayYes(tap, "Nadia"); }
  F["at"] = letAdd(end, 1); F["hour"] = "10"; F["unit"] = u[0]; F["key_to"] = ""; F["check"] = "move_in"; F["found"] = "good";
}

// ---- the shell parts on this device (41 B)
const PATH = "/property/care";
const DOORS: readonly [View, string][] = [["jobs", "of_page_prp_repairs"], ["ready", "cph_ready"], ["look", "cph_look"], ["meters", "prp_meters"], ["keys", "cph_keys"]];
const doors = () => DOORS;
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
const WHY: Record<string, string> = { not_allowed: "sch_why_not_allowed", no_yes_to_enter: "prp_tenant_has_not_said", quote_waiting: "prp_price_waiting_yes", lower_than_last: "prp_lower_than_last_reading", own_work: "cph_own_work", days: "cph_once_a_day", already_out: "cph_key_is_out" };
function said(r: LetRes, word = "acl_ok_kept"): boolean { NOTE = r.ok ? { ok: true, text: t(word) } : { ok: false, text: t(WHY[r.why ?? ""] ?? "prp_check_what_you_typed"), ...(r.why === "not_allowed" ? { how: t("fd_ask_manager") } : {}) }; return r.ok; }
const note = (): string => (NOTE ? noticeHtml(t, NOTE.ok ? { level: "success", text: NOTE.text } : { level: "warning", text: NOTE.text, how: NOTE.how ?? t("fd_check_retry") }) : "");
const CP_KIND: Record<LcKind, string> = { gas: "prp_gas_smell", fire: "prp_fire", flood: "prp_water_coming_in", no_power: "prp_no_power", no_water: "prp_no_water", locked_out: "prp_locked_out", heating: "prp_heating", plumbing: "prp_plumbing", electric: "prp_electric", appliance: "prp_appliance", door_window: "prp_door_window", pest: "prp_pests", shared_area: "prp_shared_area", other: "acl_bk_other" };
const CP_METER: Record<string, string> = { power: "prp_power", water: "prp_water", gas: "prp_gas", heat: "prp_heating" };
const CP_FOUND: readonly (readonly [string, string])[] = [["good", "cph_good"], ["worn", "cph_worn"], ["damaged", "cph_damaged"], ["missing", "cph_gone"]];
const CP_STEP: Record<string, string> = { empty: "cph_step_empty", repaired: "cph_step_repaired", cleaned: "cph_step_cleaned", checked: "cph_step_checked" };
const openJobs = (): LcJob[] => { const r = { urgent: 0, soon: 1, normal: 2 }; return CARE.jobs.filter((j) => j.state === "new" || j.state === "given").sort((a, b) => r[a.haste] - r[b.haste] || a.t - b.t); };
const whereOf = (j: LcJob): string => [t(CP_KIND[j.kind]), ...(j.kind === "shared_area" && !j.unit ? [] : [unitName(j.unit)])].join(" · ");
const danger = (): string => { const j = openJobs().find((x) => x.haste === "urgent"); return j ? alertNoteHtml(t, { word: "urgent", text: `${t(CP_KIND[j.kind])}: ${unitName(j.unit)}`, how: t("cph_go_now") }) + `<button class="primary" data-act="open:${j.id}">${esc(t("sc_show"))}</button>` : ""; };

function homeView(): string {
  return `<h2>${esc(t("cph_today"))}</h2>${danger()}<p>${esc(t("cph_open_jobs", { n: openJobs().length }))}</p><div class="tiles">${doors().map(([v, k]) => `<button class="secondary" data-act="view:${v}">${esc(t(k))}</button>`).join("")}</div>`;
}
function jobsView(): string {
  const l = openJobs();
  return `${backLink()}<h2>${esc(t("of_page_prp_repairs"))}</h2>${note()}${l.length ? "" : `<p class="sub">${esc(t("sd_none"))}</p>`}${l.map((j) => `<section class="mcard" aria-labelledby="j${j.id}"><h3 id="j${j.id}" dir="auto">${esc(j.what)}</h3><p>${j.haste === "urgent" ? `<strong>${esc(t("al_urgent"))}</strong> · ` : ""}${esc(whereOf(j))} · ${esc(clock(j.t))}</p><button class="secondary" data-act="open:${j.id}">${esc(t("sc_show"))}</button></section>`).join("")}`;
}
/** One job from the report to the end. A time waits for the tenant's yes unless the job is urgent or nobody lives there. */
function jobView(): string {
  const j = CARE.jobs.find((x) => x.id === S.job); if (!j) return jobsView();
  const v = j.visit, enter = CARE.mayEnter(j.id), mine = j.worker !== null;
  const time = `${field("at", "sc_f_day", letAdd(CDAY, 1))}${field("hour", "prp_hour_0_23", "10")}<button class="${v ? "secondary" : "primary"}" data-act="ask">${esc(t("prp_ask_tenant"))}</button>`;
  return `${backLink()}<h2 dir="auto">${esc(j.what)}</h2>${note()}<p>${esc(whereOf(j))}</p>${j.entry ? `<p><strong>${esc(t("prp_dk_entry"))}</strong> <span dir="auto">${esc(j.entry)}</span></p>` : ""}${j.again.map((x) => `<p dir="auto">${esc(t("prp_not_fixed", { why: x.note }))}</p>`).join("")}
    ${j.state === "done" ? noticeHtml(t, { level: "success", text: t("prp_done_waiting_tenant") }) : !mine ? `<button class="primary" data-act="take">${esc(t("cph_take"))}</button>` : `
      ${enter ? noticeHtml(t, { level: "success", text: t(j.unit && j.haste !== "urgent" ? "cph_may_enter" : "cph_may_enter_now") }) : noticeHtml(t, { level: "warning", text: t("prp_tenant_has_not_said"), how: v ? `${t("cph_asked_for")} ${C.date(v.from * 1000)}, ${clock(v.from)}` : t("cph_ask_first") })}
      ${enter ? `<section class="mcard">${field("done", "cph_what_done", t("prp_new_tap"))}${field("cost", "prp_what_cost", "80.00")}<button class="primary" data-act="finish">${esc(t("cph_finish"))}</button></section>` : `<section class="mcard">${time}</section>`}`}`;
}
/** Looking round a home: every line says how it was found; anything but good needs words. */
function lookView(): string {
  const c = CARE.checks.at(-1);
  return `${backLink()}<h2>${esc(t("cph_look"))}</h2>${note()}${select("unit", "prp_home_unit", LETS.units.map((u) => [u.id, u.name] as const))}${select("check", "acl_col_journal_kind", [["move_in", t("prp_when_moving_in")], ["move_out", t("prp_when_moving_out")], ["routine", t("cph_routine")]])}
    ${ITEMS.length ? `<section class="mcard">${ITEMS.map((i, n) => `<div class="row"><strong dir="auto">${esc(i.room)} · ${esc(i.item)}</strong><span dir="auto">${esc(t(CP_FOUND.find(([k]) => k === i.found)![1]))}${i.note ? ` · ${esc(i.note)}` : ""}</span><button class="secondary" data-act="drop:${n}">${esc(t("dv_take_back"))}</button></div>`).join("")}</section>` : ""}
    <section class="mcard">${field("room", "sch_room", t("cph_kitchen"))}${field("item", "cph_item", t("prp_door_window"))}${select("found", "cph_found", CP_FOUND.map(([a, b]) => [a, t(b)] as const))}${field("words", "cph_words", t("prp_door_broken"))}<button class="secondary" data-act="line">${esc(t("cph_add_line"))}</button></section>
    ${ITEMS.length ? `<button class="primary" data-act="looked">${esc(t("cph_look_done"))}</button>` : ""}${c ? `<p class="sub">${esc(t("cph_look_waits", { home: unitName(c.unit) }))}</p>` : ""}`;
}
const units3 = (n: number): string => new Intl.NumberFormat(C.locale(), { maximumFractionDigits: 3 }).format(n / 1000);
function metersView(): string {
  return `${backLink()}<h2>${esc(t("prp_meters"))}</h2>${note()}${CARE.meters.map((m) => { const last = m.reads.at(-1); return `<section class="mcard" aria-labelledby="m${m.id}"><h3 id="m${m.id}">${esc(t(CP_METER[m.kind]!))} · ${esc(m.units.map(unitName).join(", "))}</h3><p class="sub">${esc(t("prp_last_reading"))}: ${last ? `${esc(units3(last.value))} · ${esc(C.date(Date.parse(`${last.day}T12:00:00Z`)))}` : "–"}</p>${field(`r_${m.id}`, "cph_reading", "123.456")}<button class="secondary" data-act="read:${m.id}">${esc(t("acl_save"))}</button></section>`; }).join("")}`;
}
function keysView(): string {
  return `${backLink()}<h2>${esc(t("cph_keys"))}</h2>${note()}${field("key_to", "cph_key_to", "Pia")}<section class="mcard">${CARE.keys.map((k) => { const o = k.out.at(-1), out = o && o.back === null; return `<div class="row"><strong dir="auto">${esc(k.what === unitName(k.unit) ? k.what : `${unitName(k.unit)} · ${k.what}`)}</strong><span dir="auto">${out ? esc(t("cph_key_with", { name: o.to })) : esc(t("cph_key_here"))}</span><button class="secondary" data-act="${out ? "keyin" : "keyout"}:${k.id}">${esc(t(out ? "cph_key_back" : "cph_key_give"))}</button></div>`; }).join("")}</section>`;
}
/** An empty home step by step; the last check is somebody else's, and only then can it be let again. */
function readyView(): string {
  const l = CARE.ready.filter((r) => !r.steps.checked);
  return `${backLink()}<h2>${esc(t("cph_ready"))}</h2>${note()}${l.length ? "" : `<p class="sub">${esc(t("sd_none"))}</p>`}${l.map((r) => { const next = PROPERTY.upkeep.steps.find((s) => !r.steps[s])!; return `<section class="mcard" aria-labelledby="r${r.unit}"><h3 id="r${r.unit}">${esc(unitName(r.unit))}</h3>${PROPERTY.upkeep.steps.map((s) => `<div class="row"><strong>${esc(t(CP_STEP[s]!))}</strong><span dir="auto">${r.steps[s] ? esc(PEOPLE.find((p) => p.id === r.steps[s]!.by)?.name ?? "") : esc(t("cph_not_yet"))}</span></div>`).join("")}${next === "checked" && [r.steps.repaired!.by, r.steps.cleaned!.by].includes(me()) ? `<p class="sub">${esc(t("cph_own_work"))}</p>` : `<button class="primary" data-act="step:${r.unit}:${next}">${esc(t("cph_mark_step", { step: t(CP_STEP[next]!) }))}</button>`}</section>`; }).join("")}`;
}
const RULE: Partial<Record<View, string>> = { job: "cph_rule_enter", ready: "cph_rule_ready", look: "cph_rule_look" };

const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "property.care_phone", "Property caretaker phone", { short_side: 390, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** A staff phone has a touch screen or a keypad with no touch (catalog/devices.v1.json: the staff phone); the panel chooses. */
const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
function draw(): void { if (!SEEDED) return; drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the day and each task; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: "home", path: PATH, step: S.view === "home" ? undefined : S.view } : null),
    state: S, keys: ["view", "job"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "phone" });
}
function back(): void { NOTE = null; if (TRAIL?.canBack()) TRAIL.back(); else { S.view = S.view === "job" ? "jobs" : "home"; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  const turned = DM.touch() ? S.turn ?? "upright" : "upright";      // TURN UPDATE 76.8: the phone is tried both ways
  document.querySelector(".phone")?.setAttribute("data-turn", turned);
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: DM.touch() ? "phone.touch" : "phone.keypad", width: 390, height: 844 })));
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-property")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures); el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${body()}</div>${DSH.overlay()}`; }
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function body(): string {
  if (GATE.limited) return `<p class="sub">${esc(t("sd_none"))}</p>`;
  const page = S.view === "jobs" ? jobsView() : S.view === "job" ? jobView() : S.view === "look" ? lookView() : S.view === "meters" ? metersView() : S.view === "keys" ? keysView() : S.view === "ready" ? readyView() : homeView(), rule = RULE[S.view];
  return `${page}${rule ? `<p class="sub">${esc(t(rule))}</p>` : ""}`;
}
/** Events say what was done with references only: never a name, what was found or a place. */
const wrote = (type: string, payload: Record<string, unknown>): void => { LOG.emit(type, payload); };
const minor = (x: string): number => { if (!x.trim()) return 0; const d = new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 0, m = new RegExp(`^(\\d{1,9})(?:[.,](\\d{1,${Math.max(d, 1)}}))?$`).exec(x.trim()); return !m || (!d && m[2]) ? NaN : Number(m[1]) * 10 ** d + (d ? Number((m[2] ?? "").padEnd(d, "0")) : 0); };
const milli = (x: string): number => { const m = /^(\d{1,9})(?:[.,](\d{1,3}))?$/.exec(x.trim()); return m ? Number(m[1]) * 1000 + Number((m[2] ?? "").padEnd(3, "0")) : NaN; };
function act(a: string): void {
  if (GATE.act(a)) return;
  const [k = "", v = "", x = ""] = a.split(":");
  if (k === "back") { back(); return; }
  if (!GATE.open || GATE.limited) { draw(); return; }
  if (k === "view") { NOTE = null; S.view = v as View; }
  else if (k === "open") { NOTE = null; S.job = v; S.view = "job"; }
  else if (k === "take") { if (said(CARE.give(S.job, me(), me()))) { NOTE = null; wrote("HomeRepairTaken", { job: S.job }); } }
  else if (k === "ask") { const h = Number(F["hour"]), from = Date.parse(`${F["at"] ?? ""}T00:00:00Z`) / 1000 + h * 3600; if (said(/^\d{1,2}$/.test(F["hour"] ?? "") && h < 24 && Number.isFinite(from) ? CARE.visit(S.job, me(), from, from + 7200) : { ok: false, why: "typed" }, "cph_asked")) wrote("HomeVisitAsked", { job: S.job }); }
  else if (k === "finish") { if (said(CARE.finish(S.job, me(), { note: F["done"] ?? "", cost: minor(F["cost"] ?? "") }))) { NOTE = null; F["done"] = ""; F["cost"] = ""; wrote("HomeRepairDone", { job: S.job }); } }
  else if (k === "line") { const i: LcItem = { room: (F["room"] ?? "").trim(), item: (F["item"] ?? "").trim(), found: (F["found"] ?? "good") as LcItem["found"], note: (F["words"] ?? "").trim(), photos: [] }; if (!i.room || !i.item || (i.found !== "good" && !i.note)) NOTE = { ok: false, text: t("cph_line_needs") }; else { NOTE = null; ITEMS.push(i); F["item"] = ""; F["words"] = ""; F["found"] = "good"; } }
  else if (k === "drop") ITEMS.splice(Number(v), 1);
  else if (k === "looked") { if (said(CARE.look(me(), { unit: F["unit"] ?? "", kind: (F["check"] ?? "routine") as "move_in", items: ITEMS }))) { ITEMS = []; wrote("HomeLookedOver", { kind: F["check"] ?? "routine" }); } }
  else if (k === "read") { if (said(CARE.read(v, me(), CDAY, milli(F[`r_${v}`] ?? "")))) { F[`r_${v}`] = ""; wrote("MeterRead", { meter: v }); } }
  else if (k === "keyout") { if (said(CARE.keyOut(v, me(), F["key_to"] ?? ""))) { F["key_to"] = ""; wrote("KeyGivenOut", { key: v }); } }
  else if (k === "keyin") { if (said(CARE.keyBack(v, me()))) wrote("KeyCameBack", { key: v }); }
  else if (k === "step") { if (said(CARE.step(me(), v, x as "empty"))) wrote("HomeReadyStep", { unit: v, step: x }); }
  draw();
}
const STATES = ["lock_screen", "duress", "home", "calm", "jobs", "job", "job_no_yes", "job_yes", "look", "meters", "keys", "ready", "ready_check"];
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STATES, (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); seed(); S.view = "home"; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(k); S.view = k === "calm" ? "home" : k.startsWith("job_") ? "job" : k.startsWith("ready") ? "ready" : k as View; if (k === "job") act("take"); draw(); }); draw(); });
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
