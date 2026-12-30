/** LynkMotion driver phone (build section 7B; LOCATION UPDATE, master blueprint section 91, emulator motion.driver_phone). The driver
 *  signs in with their own PIN, checks the vehicle before the trip, answers job offers and marks each job on the way, arrived and
 *  done with the customer's code or a photo of the parcel, or says why it could not be done. The screens run on the real engines
 *  (ts/src/motionlive.ts LiveMotion, ts/src/dispatchlive.ts LiveDispatch): an unsafe fault keeps the vehicle in until someone else
 *  repairs it and a manager clears it. Everything works offline and is sent when a link exists. Sample data only. */
import { alertNoteHtml } from "../../../ts/src/alertcard.js";
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, newId, panelChange, panelHtml, plain, randomBelow, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { designedState, panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { LiveMotion } from "../../../ts/src/motionlive.js";
import type { MoCheckItem, MoFault } from "../../../ts/src/motionlive.js";
import { LiveDispatch, dsWay } from "../../../ts/src/dispatchlive.js";
import type { DsDriver, DsFail, DsJob, DsState } from "../../../ts/src/dispatchlive.js";
import { LiveFleetWork } from "../../../ts/src/fleetwork.js";
import type { FwRound } from "../../../ts/src/fleetwork.js";
import { LiveDispatchDay } from "../../../ts/src/dispatchmore.js";
import type { DmoQuick } from "../../../ts/src/dispatchmore.js";
import { LiveOpenJobs } from "../../../ts/src/dispatchopen.js";
import { LiveFleetMore } from "../../../ts/src/fleetmore.js";
import { LiveGarageBook } from "../../../ts/src/garagebook.js";
import { LiveDispatchWeek } from "../../../ts/src/dispatchweek.js";
import type { DwkPaper } from "../../../ts/src/dispatchweek.js";
import { MOTION } from "../../../ts/src/motion.generated.js";
import { uploadHtml } from "../../../ts/src/placeholder.js";

declare const DATA: Build;
type View = "home" | "check" | "jobs" | "job" | "seats";
const S: PanelState & { view: View; open: string; typed: string; msg: string; ticks: number; failing: boolean; marks: Partial<Record<MoCheckItem, MoFault>> } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "home", open: "", typed: "", msg: "", ticks: 0, failing: false, marks: {} };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each driver signs in with their own PIN, so every check and every job is tied to a
 *  person. 8642 is the driver's sample duress PIN: the phone looks the same but shows no jobs, while the alert leaves silently.
 *  Samples only: a real phone keeps a slow salted hash in its encrypted database. */
const STAFF = new StaffLock([
  { person: "d1", name: "Jean", role: "rider", pin: "1357", duress: "8642" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "motion-driver-phone", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engines, with sample data
const PEOPLE = [{ id: "o1", role: "owner" }, { id: "m1", role: "manager" }, { id: "d1", role: "driver" }], ME = "d1", DEPOT = [0, 0] as const;
/** The sample code at the back of the sample bus. */
const BACK = "K7P-24M";
const now = (): number => Math.floor(Date.now() / 1000);
let M = new LiveMotion(PEOPLE, now), D = new LiveDispatch(PEOPLE, now), F = new LiveFleetWork(M, (c) => c), VAN = "", BUS = "", CODES: Record<string, string> = {}, NUM: Record<string, number> = {}, CHECKED = false, X = new LiveDispatchDay(D), WEEK = new LiveDispatchWeek(X), NOTE = "", NOTE_BAD = "", PAPER_BAD = "", PKIND: DwkPaper = "delivery_note";
let OPEN = new LiveOpenJobs(D, X), BOOK = new LiveGarageBook(new LiveFleetMore(M), () => new Date(now() * 1000).toISOString().slice(0, 10)), FUEL = { l: "", c: "", full: true, file: null as { name: string; data: Uint8Array } | null, bad: "", ok: "" };
const driver = (): DsDriver => ({ id: ME, on_duty: true, place: DEPOT, room: 10, skills: [] });
function seed(): void {
  M = new LiveMotion(PEOPLE, now); D = new LiveDispatch(PEOPLE, now); X = new LiveDispatchDay(D); WEEK = new LiveDispatchWeek(X); PAPER_BAD = ""; PKIND = "delivery_note"; NOTE = ""; NOTE_BAD = ""; CODES = {}; NUM = {}; CHECKED = false; S.marks = {};
  VAN = M.addUnit({ name: "Van 7", kind: "vehicle", tank: 60_000, reading_m: 48_200_000, by: "m1" }).id!;
  M.addPlan({ unit: VAN, name: "service", metres: 10_000_000, by: "m1" });
  M.give(VAN, ME, "m1");
  // The driver's bus: a code is fixed at its back, and a round closes only when the driver has walked there (ts/src/fleetwork.ts).
  F = new LiveFleetWork(M, (c) => plain(c).toUpperCase().replace(/[^A-Z0-9]/g, "")); BUS = M.addUnit({ name: "Bus 2", kind: "vehicle", tank: 90_000, reading_m: 91_400_000, by: "m1" }).id!; M.give(BUS, ME, "m1"); F.setCode(BUS, BACK, "m1");
  ([[1042, 1, "code"], [1043, 2, "photo"], [1044, 3, "code"]] as const).forEach(([n, far, proof], i) => {
    const id = D.add({ ref: `job-${n}`, place: [0, far * 10_000], proof, by: "m1" }).id!;
    NUM[id] = n; CODES[id] = String(Math.floor(100000 + Math.random() * 900000));
    D.offer(id, ME, "m1"); if (i === 0) D.answer(id, ME, true);
  });
  OPEN = new LiveOpenJobs(D, X); BOOK = new LiveGarageBook(new LiveFleetMore(M), () => new Date(now() * 1000).toISOString().slice(0, 10)); FUEL = { l: "", c: "", full: true, file: null, bad: "", ok: "" };
  for (const [n, far] of [[1050, 2], [1051, 4]] as const) { const id = D.add({ ref: `job-${n}`, place: [0, far * 10_000], proof: "code", load: 1, by: "m1" }).id!; NUM[id] = n; CODES[id] = String(randomBelow(900_000) + 100_000); OPEN.share("m1", id, true); }
}
const AREA: Record<number, string> = { 1042: "area_1", 1043: "area_2", 1044: "area_3", 1050: "area_2", 1051: "area_3" };
const mine = (): DsJob[] => D.jobs.filter((j) => j.driver === ME || j.log.some((l) => l.by === ME));
const job = (): DsJob | undefined => D.job(S.open);
const unsafe = (): boolean => M.blocks(VAN, ME).unsafe.length > 0;
const stateWord = (st: DsState): string => (st === "offered" ? t("mdp_s_offered") : st === "accepted" ? t("st_accepted") : st === "on_the_way" ? t("mdp_s_on_the_way") : st === "arrived" ? t("mdp_s_arrived") : st === "done" ? t("ppl_at_done") : st === "failed" ? t("st_failed") : t("st_queued"));
const itemWord = (i: MoCheckItem): string => t(i === "brakes" ? "mdp_i_brakes" : i === "tyres" ? "mdp_i_tyres" : i === "lights" ? "mdp_i_lights" : i === "steering" ? "mdp_i_steering" : i === "fluids" ? "mdp_i_fluids" : i === "mirrors" ? "mdp_i_mirrors" : i === "belts" ? "mdp_i_belts" : "mdp_i_load");
const reasonWord = (r: DsFail): string => t(r === "nobody_there" ? "mdp_r_nobody_there" : r === "refused" ? "mdp_r_refused" : r === "address_problem" ? "mdp_r_address_problem" : r === "damaged" ? "mdp_r_damaged" : r === "unit_problem" ? "mdp_r_unit_problem" : "mdp_r_unsafe_place");
const round = (): FwRound | undefined => F.rounds.filter((r) => r.unit === BUS).at(-1);
const PATH: Record<View, string> = { seats: "/motion/checks", home: "/motion", check: "/motion/checks/new", jobs: "/motion/jobs", job: "/motion/jobs" };

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH[S.view] }),
  entries: (): Entry[] => [{ id: "check", kind: "action", title: t("mdp_check"), act: "view:check" }, { id: "jobs", kind: "action", title: t("mdp_jobs"), act: "view:jobs" }, ...(GATE.limited ? [] : [{ id: "seats", kind: "action", title: t("mdp_b_title"), act: "view:seats" } as Entry]),
    ...(GATE.limited ? [] : mine().map((j): Entry => ({ id: j.id, kind: "order", title: t("mdp_job", { n: NUM[j.id] ?? 0 }), subtitle: stateWord(j.state), act: `open:${j.id}` })))],
  account: () => sampleAccount(t, GATE.role() || "rider", ["rider", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
function home(): string {
  const waiting = !S.online && LOG.pending().count ? designedState("sync_pending", t, DATA.statePictures, S.dark, null) : "";
  const due = M.due(VAN)[0]?.state ?? "ok", km = Math.floor(M.odometer(VAN) / 1000);
  return `${waiting}<h2>${esc(t("mdp_today"))}</h2>${unsafe() ? alertNoteHtml(t, { word: "please_check", text: t("mdp_unsafe_note"), how: t("fd_ask_manager") }) : ""}
    <section class="mcard" aria-labelledby="mVan"><h3 id="mVan">${esc(t("mdp_vehicle"))}</h3><p><strong>Van 7</strong></p><p>${esc(t("mdp_km", { n: new Intl.NumberFormat(C.locale()).format(km) }))}</p>
      <p>${esc(t(due === "due" ? "mdp_service_due" : due === "soon" ? "mdp_service_soon" : "mdp_service_ok"))}</p>${CHECKED ? `<p>${icon("ui-check")}${esc(t("mdp_checked"))}</p>` : ""}</section>
    <div class="mgrid"><button class="${CHECKED ? "secondary" : "primary"}" data-act="view:check">${esc(t("mdp_check"))}</button><button class="${CHECKED ? "primary" : "secondary"}" data-act="view:jobs">${esc(t("mdp_jobs"))}</button></div>${fuel()}${bus()}${appShortFooter(C)}`;
}
/** The bus on Today: the round that must be ended, or the seats nobody has looked at yet. */
function bus(): string {
  if (GATE.limited) return "";
  const r = round(), open = r?.closed === null;
  return `<section class="mcard" aria-labelledby="mBus"><h3 id="mBus">${esc(t("mdp_b_title"))}</h3><p><strong><bdi>Bus 2</bdi></strong></p>${open ? alertNoteHtml(t, { word: r.told ? "urgent" : "please_check", text: t("mdp_b_open"), how: t("mdp_b_walk") }) : r ? `<p>${icon("ui-check")}${esc(t("mdp_b_done"))}</p>` : ""}
    <p><button class="${open ? "primary" : "secondary"}" data-act="${open ? "view:seats" : "endround"}">${esc(t(open ? "mdp_b_go" : "mdp_b_end"))}</button></p></section>`;
}
/** The walk to the back of the bus: only the code fixed there closes the round. It works with no link. */
function seats(): string {
  const r = round(), open = r?.closed === null;
  return `${backLink()}<h2>${esc(t("mdp_b_title"))}</h2><p><strong><bdi>Bus 2</bdi></strong></p>${open ? `${alertNoteHtml(t, { word: r.told ? "urgent" : "please_check", text: t("mdp_b_open"), how: t("mdp_b_walk") })}
    ${S.msg ? noticeHtml(t, { level: "error", text: S.msg, field: "backCode", how: t("fd_type_again") }) : ""}
    <label class="codebox backcode" for="backCode">${esc(t("mdp_b_code"))}<input id="backCode" autocapitalize="characters" spellcheck="false" placeholder="A2C-34D" data-field="back" value="${esc(S.typed)}" autocomplete="off"></label>
    <button class="primary" data-act="readback" ${S.typed.length >= MOTION.work.seats.code_min ? "" : `disabled data-why="${esc(t("mdp_b_walk"))}"`}>${esc(t("mdp_b_read"))}</button><p class="hint">${esc(t("bd_sample"))}: ${BACK}</p>`
    : r ? noticeHtml(t, { level: "success", text: t("mdp_b_done") }) : `<button class="primary" data-act="endround">${esc(t("mdp_b_end"))}</button>`}`;
}
function check(): string {
  const opts = (i: MoCheckItem): string => ([["", "ok"], ["minor", "mdp_minor"], ["unsafe", "mdp_unsafe"]] as const).map(([v, w]) => `<button data-act="mark:${i}:${v}" aria-pressed="${(S.marks[i] ?? "") === v}">${esc(t(w))}</button>`).join("");
  return `${backLink()}<h2>${esc(t("mdp_check"))}</h2>${S.msg ? (unsafe() ? alertNoteHtml(t, { word: "please_check", text: S.msg, how: t("fd_ask_manager") }) : noticeHtml(t, { level: "success", text: S.msg })) : ""}
    <ul class="mcheck" data-order="fixed" data-why="steps">${MOTION.checks.items.map((i) => `<li><strong>${esc(itemWord(i))}</strong><div class="mopts" role="group" aria-label="${esc(itemWord(i))}">${opts(i)}</div></li>`).join("")}</ul>
    <button class="primary" data-act="savecheck" data-saves>${esc(t("mdp_save_check"))}</button>`;
}
function jobs(): string {
  const list = GATE.limited ? [] : mine();
  return `${backLink()}<h2>${esc(t("mdp_jobs"))}</h2>${list.length ? `<ul class="jobs" data-order="fixed" data-why="time_size">${list.map((j) => `<li><button data-act="open:${j.id}"><strong>${esc(t("mdp_job", { n: NUM[j.id] ?? 0 }))}</strong><span>${esc(t(AREA[NUM[j.id] ?? 0] ?? "area_1"))}</span><span class="st st-${j.state}">${esc(stateWord(j.state))}</span>${icon("ui-chevron-right")}</button></li>`).join("")}</ul>` : `<p class="note">${esc(t("mdp_no_jobs"))}</p>`}${taking()}`;
}
/** Jobs the office opened to its drivers: the first who takes one has it. */
function taking(): string {
  const l = GATE.limited ? [] : OPEN.list(driver()); if (!l.length) return "";
  return `<section class="mcard roomy" aria-labelledby="mOpen"><h3 id="mOpen">${esc(t("mdp_o_title"))}</h3><p class="hint">${esc(t("mdp_o_note"))}</p>${S.msg ? noticeHtml(t, { level: "warning", text: S.msg, how: t(S.online ? "fd_check_retry" : "fd_go_online") }) : ""}${l.map((x) => `<p><strong>${esc(t("mdp_job", { n: NUM[x.job] ?? 0 }))}</strong> · ${esc(t(AREA[NUM[x.job] ?? 0] ?? "area_1"))}</p><button class="secondary" data-act="take:${x.job}">${esc(t("mdp_o_take"))}</button>`).join("")}</section>`;
}
/** A fill written down where it happened, with a photo of the receipt. It works with no internet. */
function fuel(): string {
  if (GATE.limited) return ""; const box = (id: "l" | "c", word: string, eg: string): string => `<label class="notebox" for="fuel_${id}">${esc(t(word))}<input id="fuel_${id}" data-field="fuel_${id}" inputmode="decimal" autocomplete="off" value="${esc(FUEL[id])}" placeholder="${esc(eg)}"></label>`;
  return `<section class="mcard roomy" aria-labelledby="mFuel"><h3 id="mFuel">${esc(t("mdp_f_title"))}</h3>${FUEL.ok ? noticeHtml(t, { level: "success", text: FUEL.ok }) : ""}${FUEL.bad ? noticeHtml(t, { level: "error", text: FUEL.bad, field: "fuel_l", how: t("fd_type_again") }) : ""}${box("l", "mdp_f_amount", "42.5")}${box("c", "mdp_f_cost", "61.20")}
    <button class="secondary" role="checkbox" aria-checked="${FUEL.full}" data-act="fuelfull">${FUEL.full ? icon("ui-check") : `<span class="mbox" aria-hidden="true"></span>`}<span>${esc(t("mdp_f_full"))}</span></button>${FUEL.file ? uploadHtml(FUEL.file.name, 100, S.online ? "sent" : "queued", t) : ""}
    <div class="mfile"><input class="bd-file" id="fFile" type="file" data-field="ffile" accept=".jpg,.jpeg,.png,.webp,.pdf"><label class="secondary bd-upload" for="fFile">${icon("ui-plus")}<span>${esc(t("mdp_f_photo"))}</span></label></div><button class="primary" data-act="fuelsave" data-saves>${esc(t("mdp_f_save"))}</button></section>`;
}
/** Figures as people type them, to whole thousandths or whole minor units; null when it is no such figure. */
const figure = (s: string, places: number): number | null => { const m = new RegExp(`^(\\d{1,7})${places ? `(?:[.,](\\d{1,${places}}))?` : ""}$`).exec(plain(s).trim()); return m ? Number(m[1]) * 10 ** places + Number((m[2] ?? "").padEnd(places, "0") || 0) : null; };
function fuelSave(): void {
  const cur = C.pack().currency, l = figure(FUEL.l, 3), c = figure(FUEL.c, new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 0); if (!l || c === null) { FUEL.bad = t("mdp_f_why"); FUEL.ok = ""; return; }
  const r = M.addFill({ unit: VAN, amount: l, cost: c, currency: cur, full: FUEL.full, by: ME }), p = r.ok && FUEL.file ? BOOK.receipt(ME, r.id!, FUEL.file) : null; if (!r.ok) { FUEL.bad = t("mdp_f_why"); return; } FUEL = { l: "", c: "", full: true, file: null, bad: "", ok: t(p && !p.ok ? "mdp_paper_why" : "mdp_f_saved") };
}
function detail(j: DsJob): string {
  const st = j.state, blocked = unsafe();
  const steps = st === "offered" ? `<button class="primary" data-act="answer:yes">${esc(t("emk_accept"))}</button><button class="secondary" data-act="answer:no">${esc(t("ntf_act_deny"))}</button>`
    : st === "accepted" ? `<button class="primary" data-act="step:on_the_way" ${blocked ? `disabled data-why="${esc(t("mdp_blocked"))}"` : ""}>${esc(t("mdp_go"))}</button>${blocked ? alertNoteHtml(t, { word: "please_check", text: t("mdp_blocked"), how: t("mdp_unsafe_note") }) : ""}`
    : st === "on_the_way" ? `<button class="primary" data-act="step:arrived">${esc(t("mdp_arrive"))}</button><button class="secondary" data-act="failing">${esc(t("mdp_fail"))}</button>`
    : st === "arrived" ? (j.proof === "photo" ? `<button class="primary" data-act="done:photo">${icon("ui-receipt")}${esc(t("mdp_photo"))}</button>`
      : `<label class="codebox">${esc(t("mdp_code"))}<input id="jobCode" inputmode="numeric" maxlength="6" data-sensitive data-field="code" value="${esc(S.typed)}" autocomplete="off"></label><button class="primary" data-act="done:code" ${S.typed.length === 6 ? "" : "disabled"}>${esc(t("ppl_at_done"))}</button><p class="hint">${esc(t("mdp_code"))}: ${esc(CODES[j.id] ?? "")}</p>`)
      + `<button class="secondary" data-act="failing">${esc(t("mdp_fail"))}</button>` : "";
  const reasons = S.failing ? `<div class="mreasons" role="group" aria-label="${esc(t("mdp_fail"))}">${MOTION.jobs.fail_reasons.map((r) => `<button class="secondary" data-act="fail:${r}">${esc(reasonWord(r))}</button>`).join("")}</div>` : "";
  return `${backLink()}<h2>${esc(t("mdp_job", { n: NUM[j.id] ?? 0 }))}</h2><p>${esc(t(AREA[NUM[j.id] ?? 0] ?? "area_1"))}</p><p class="state">${esc(stateWord(st))}</p>
    ${S.msg ? noticeHtml(t, { level: "error", text: S.msg, ...(WEEK.open(j.id).length ? { how: t("mdp_tl_tick") } : { field: "jobCode", how: t("fd_type_again") }) }) : ""}${reasons || steps}${S.failing ? "" : tasks(j) + notes(j) + papers(j)}`;
}
/** The office's list for this job. A task that must be done holds the last step open; nothing is ticked while driving. */
function tasks(j: DsJob): string {
  const l = WEEK.tasks[j.id]?.items ?? []; if (!l.length || !["accepted", "on_the_way", "arrived"].includes(j.state)) return ""; const way = j.state === "on_the_way";
  return `<section class="mcard" aria-labelledby="mTasks"><h3 id="mTasks">${esc(t("mdp_tl_tasks"))}</h3>${way ? `<p>${esc(t("mdp_n_driving"))}</p>` : ""}<ul class="mtasks" data-order="fixed" data-why="steps">${l.map((x, i) => `<li><button class="secondary" role="checkbox" aria-checked="${!!x.done}" data-act="task:${i}"${way ? ` disabled data-why="${esc(t("mdp_n_driving"))}"` : ""}>${x.done ? icon("ui-check") : `<span class="mbox" aria-hidden="true"></span>`}<span dir="auto">${esc(x.text)}${x.must ? `<br><span class="hint">${esc(t("mdp_tl_needed"))}</span>` : ""}</span></button></li>`).join("")}</ul></section>`;
}
const PAPER: Record<DwkPaper, string> = { delivery_note: "mdp_pk_delivery_note", receipt: "mdp_pk_receipt", damage: "mdp_pk_damage", other: "mdp_pk_other" };
/** Papers and photos from this job, kept with it in LynkFiles; not while driving. */
function papers(j: DsJob): string {
  if (!["accepted", "arrived"].includes(j.state)) return ""; const l = WEEK.read(ME, j.id);
  return `<section class="mcard" aria-labelledby="mPapers"><h3 id="mPapers">${esc(t("mdp_papers"))}</h3><p class="hint">${esc(t("mdp_paper_rule"))}</p>${l.map((p) => `<p><strong>${esc(t(PAPER[p.kind]))}</strong> </p>${uploadHtml(p.name, 100, S.online ? "sent" : "queued", t)}<p class="hint">${S.online ? `${esc(t("mdp_paper_sent"))} · ` : ""}${esc(C.clock(p.t * 1000))}</p>`).join("")}${PAPER_BAD ? noticeHtml(t, { level: "error", text: PAPER_BAD, how: t("mdp_paper_add") }) : ""}
    <label class="notebox" for="pKind">${esc(t("mdp_paper_kind"))}<select id="pKind" data-field="pkind">${MOTION.week.paper_kinds.map((k) => `<option value="${k}"${k === PKIND ? " selected" : ""}>${esc(t(PAPER[k]))}</option>`).join("")}</select></label><div class="mfile"><input class="bd-file" id="pFile" type="file" data-field="pfile" accept=".jpg,.jpeg,.png,.webp,.pdf"><label class="secondary bd-upload" for="pFile">${icon("ui-plus")}<span>${esc(t("mdp_paper_add"))}</span></label></div></section>`;
}
async function takePaper(file: File, job: string): Promise<void> {
  const data = new Uint8Array(await file.arrayBuffer()), sha = [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))].map((b) => b.toString(16).padStart(2, "0")).join(""), r = WEEK.send(ME, job, { kind: PKIND, name: file.name, data, sha }); PAPER_BAD = r.ok ? "" : t("mdp_paper_why"); draw();
}
const QUICK: Record<DmoQuick, string> = { late: "mdp_n_q_late", road_closed: "mdp_n_q_road_closed", cannot_find: "mdp_n_q_cannot_find", call_me: "mdp_n_q_call_me", understood: "mdp_n_q_understood" };
/** Notes on this job, read by the driver and the office only. On the way only the ready words can be sent; nobody types while driving. */
function notes(j: DsJob): string {
  if (j.driver !== ME || !["accepted", "on_the_way", "arrived"].includes(j.state)) return ""; const l = X.read_notes(ME, j.id), way = j.state === "on_the_way", who = (id: string): string => STAFF_NAME[id] ?? "";
  return `<section class="mcard" aria-labelledby="mNotes"><h3 id="mNotes">${esc(t("mdp_notes"))}</h3><p class="hint">${esc(t("mdp_note_rule"))}</p>${l.map((n) => `<p><strong dir="auto">${esc(n.quick ? t(QUICK[n.quick]) : n.text)}</strong><br><span class="hint">${esc(who(n.by))} · ${esc(C.clock(n.t * 1000))}</span></p>`).join("")}${way ? `<p>${esc(t("mdp_n_driving"))}</p>` : ""}
    <div class="mreasons" role="group" aria-label="${esc(t("mdp_notes"))}">${MOTION.day.notes.quick.map((q) => `<button class="secondary" data-act="quick:${q}">${esc(t(QUICK[q]))}</button>`).join("")}</div>${way ? "" : `${NOTE_BAD ? noticeHtml(t, { level: "error", text: NOTE_BAD, field: "jobNote", how: t("fd_type_again") }) : ""}<label class="notebox" for="jobNote">${esc(t("mdp_n_write"))}<input id="jobNote" data-field="note" maxlength="200" value="${esc(NOTE)}" placeholder="${esc(t("mdp_note_eg"))}" autocomplete="off"></label><button class="secondary" data-act="note" data-saves>${esc(t("mdp_n_send"))}</button>`}</section>`;
}
const STAFF_NAME: Record<string, string> = { o1: "Grace", m1: "Eric", d1: "Jean" };

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "motion.driver_phone", "Driver phone", { short_side: 390, touch: true, camera: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** A driver's phone has a touch screen or a keypad with no touch (catalog/devices.v1.json: the staff phone); the panel chooses. */
const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): today, the check, the jobs and an open job; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH[S.view], step: S.view === "job" ? "job" : undefined } : null),
    state: S, keys: ["view", "open"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "phone" });
}
function back(): void { S.failing = false; S.msg = ""; if (TRAIL?.canBack()) TRAIL.back(); else { S.view = S.view === "job" ? "jobs" : "home"; S.open = ""; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  const turned = DM.touch() ? S.turn ?? "upright" : "upright";      // TURN UPDATE 76.8: the phone is tried both ways
  document.querySelector(".phone")?.setAttribute("data-turn", turned);
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: DM.touch() ? "phone.touch" : "phone.keypad", width: 390, height: 844 })));
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-motion")}</span><strong>${esc(t("mdp_jobs"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures); const j = job();
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${S.view === "check" ? check() : S.view === "jobs" ? jobs() : S.view === "job" && j ? detail(j) : S.view === "seats" && !GATE.limited ? seats() : home()}</div>${DSH.overlay()}`; }
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function act(a: string): void {
  if (GATE.act(a)) return;
  const [k = "", v = "", x = ""] = a.split(":"); const j = job();
  if (k === "view") { S.view = v === "check" ? "check" : v === "jobs" ? "jobs" : v === "seats" ? "seats" : "home"; S.open = ""; S.typed = ""; S.msg = ""; S.failing = false; }
  else if (k === "open") { const ok = !GATE.limited && mine().some((y) => y.id === v); S.open = ok ? v : ""; S.view = ok ? "job" : "jobs"; S.typed = ""; S.msg = ""; S.failing = false; }
  else if (k === "back") { back(); return; }
  else if (k === "mark") { const i = MOTION.checks.items.find((y) => y === v); if (i) { if (x === "minor" || x === "unsafe") S.marks[i] = x; else delete S.marks[i]; } }
  else if (k === "savecheck") {
    const faults = MOTION.checks.items.flatMap((i) => (S.marks[i] ? [{ item: i, fault: S.marks[i]!, note: itemWord(i) }] : []));
    if (M.check(VAN, ME, faults).ok) { CHECKED = true; S.msg = t(faults.some((f) => f.fault === "unsafe") ? "mdp_unsafe_note" : faults.length ? "mdp_minor_note" : "mdp_all_ok"); }
  }
  else if (k === "endround") { F.endRound(BUS, ME); S.typed = ""; S.msg = ""; S.view = "seats"; }
  else if (k === "readback") { const r = round(), ok = !!r && F.readBack(r.id, S.typed).ok; S.msg = ok ? "" : t("mdp_b_wrong"); if (ok) S.typed = ""; }
  else if (k === "take" && !GATE.limited) { const r = OPEN.take(v, driver(), S.online); if (r.ok) { S.msg = ""; S.view = "job"; S.open = v; } else S.msg = t(r.why === "online" ? "mdp_o_online" : r.why === "too_many" ? "mdp_o_many" : "mdp_o_gone"); }
  else if (k === "fuelfull") FUEL.full = !FUEL.full; else if (k === "fuelsave" && !GATE.limited) fuelSave();
  else if (k === "answer" && j) { D.answer(j.id, ME, v === "yes"); if (v !== "yes") { S.view = "jobs"; S.open = ""; } }
  else if (k === "step" && j && (v === "on_the_way" || v === "arrived")) {
    if (v === "on_the_way" && unsafe()) { draw(); return; }
    if (D.mark({ job: j.id, driver: ME, state: v }).ok) {
      if (v === "on_the_way") LOG.emit("TripStarted", { trip_id: newId(), unit_id: VAN });
      else LOG.emit("TripEnded", { trip_id: newId(), unit_id: VAN, distance_m: dsWay(DEPOT, j.place), duration_s: Math.ceil((dsWay(DEPOT, j.place) * 1000) / MOTION.routes.speed_mms.vehicle) });
    }
  }
  else if ((k === "quick" || k === "note") && j && !GATE.limited) { const r = X.say(ME, j.id, k === "quick" ? { quick: v as DmoQuick } : { text: NOTE }); NOTE_BAD = r.ok ? "" : t(r.why === "contact" ? "mdp_n_w_contact" : "mdp_n_write"); if (r.ok && k === "note") NOTE = ""; }
  else if (k === "task" && j) { const x = WEEK.tasks[j.id]?.items[Number(v)]; if (x && WEEK.tick(ME, j.id, Number(v), !x.done).ok && !WEEK.open(j.id).length) S.msg = ""; }
  else if (k === "failing") S.failing = true;
  else if (k === "fail" && j) { const r = MOTION.jobs.fail_reasons.find((y) => y === v); if (r && D.mark({ job: j.id, driver: ME, state: "failed", reason: r }).ok) { S.failing = false; LOG.emit("FieldTaskDone", { job_id: j.id, outcome: "failed", fail_reason: r }); } }
  else if (k === "done" && j && j.state === "arrived") {
    const first = WEEK.open(j.id); if (first.length) { S.msg = t("mdp_tl_first", { list: first.join(", ") }); draw(); return; }
    if (v === "code" && S.typed !== CODES[j.id]) { S.msg = t("wrong_code"); draw(); return; }
    const proof = v === "photo" ? "photo" : "code";
    if (D.mark({ job: j.id, driver: ME, state: "done", proof: { kind: proof, ok: true } }).ok) { S.msg = ""; LOG.emit("FieldTaskDone", { job_id: j.id, outcome: "done", proof }); }
  }
  draw();
}
/** The review state with no internet puts the phone back online when it is left. */
let AWAY = false;
function panel(): void {
  $("#panel").innerHTML = panelHtml(DM.touch() ? ["online", "country", "dark", "lang", "turn"] : ["online", "country", "dark", "lang"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "home", "check", "unsafe", "jobs", "offline_take", "offer", "arrived", "wrong", "failing", "notes", "notes_way", "tasks", "tasks_first", "papers", "seats", "seats_late", "seats_wrong", "seats_done"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); S.view = "home"; S.open = ""; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); S.msg = ""; S.typed = ""; S.failing = false; S.open = ""; S.view = k === "check" || k === "unsafe" ? "check" : k === "home" ? "home" : "jobs";
      const first = D.jobs[0]!, second = D.jobs[1]!;
      if (k === "unsafe") { S.marks = { brakes: "unsafe", mirrors: "minor" }; M.check(VAN, ME, [{ item: "brakes", fault: "unsafe", note: itemWord("brakes") }]); CHECKED = true; S.msg = t("mdp_unsafe_note"); }
      if (k === "offline_take") { S.msg = t("mdp_o_online"); S.online = false; AWAY = true; panel(); } else if (AWAY) { S.online = true; AWAY = false; panel(); }
      if (k === "offer") { S.view = "job"; S.open = second.id; }
      if (k === "arrived" || k === "wrong" || k === "failing") { D.mark({ job: first.id, driver: ME, state: "on_the_way" }); if (k !== "failing") D.mark({ job: first.id, driver: ME, state: "arrived" }); S.view = "job"; S.open = first.id; }
      if (k === "wrong") { S.typed = "000000"; S.msg = t("wrong_code"); }
      if (k === "notes" || k === "notes_way") { X.say("m1", first.id, { text: t("mdp_note_eg") }); X.say(ME, first.id, { quick: "understood" }); if (k === "notes_way") D.mark({ job: first.id, driver: ME, state: "on_the_way" }); S.view = "job"; S.open = first.id; }
      if (k === "tasks" || k === "tasks_first" || k === "papers") { const l = WEEK.addList("m1", "A", [{ text: t("mdp_m_temp"), must: true }, { text: t("mdp_m_boxes"), must: false }]).id!; WEEK.give("m1", first.id, l); if (k !== "papers") { D.mark({ job: first.id, driver: ME, state: "on_the_way" }); D.mark({ job: first.id, driver: ME, state: "arrived" }); } else { WEEK.send(ME, first.id, { kind: "receipt", name: "IMG_2051.jpg", data: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), sha: "sample" }); PAPER_BAD = t("mdp_paper_why"); } if (k === "tasks") WEEK.tick(ME, first.id, 0); if (k === "tasks_first") S.msg = t("mdp_tl_first", { list: WEEK.open(first.id).join(", ") }); S.view = "job"; S.open = first.id; }
      if (k === "failing") S.failing = true;
      if (k.startsWith("seats")) { S.view = "seats"; F.endRound(BUS, ME); const r = round()!;
        if (k === "seats_late") { r.ended -= MOTION.work.seats.late_s; F.tick(); }
        if (k === "seats_wrong") { S.typed = "B4N-11X"; S.msg = t("mdp_b_wrong"); }
        if (k === "seats_done") F.readBack(r.id, BACK); }
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return;
    if (el.dataset["field"] === "pkind") { PKIND = el.value as DwkPaper; return; }
    if (el.dataset["field"] === "fuel_l" || el.dataset["field"] === "fuel_c") { FUEL[el.dataset["field"] === "fuel_l" ? "l" : "c"] = el.value.slice(0, 12); return; }
    if (el.dataset["field"] === "note") { NOTE = plain(el.value).slice(0, 200); return; }
    if (el.dataset["field"] === "back") { S.typed = el.value.slice(0, 12); const pos = el.selectionStart; draw(); const n = document.querySelector<HTMLInputElement>('[data-field="back"]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } return; }
    if (el.dataset["field"] === "code") { S.typed = plain(el.value).replace(/\D/g, "").slice(0, 6); const pos = el.selectionStart; draw(); const n = document.querySelector<HTMLInputElement>('[data-field="code"]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } } });
  document.addEventListener("change", (e) => { const el = e.target as HTMLInputElement, f = el.files?.[0], j = job(); if (el.dataset["field"] === "pfile" && f && j) void takePaper(f, j.id); if (el.dataset["field"] === "ffile" && f) void f.arrayBuffer().then((b) => { FUEL.file = { name: f.name, data: new Uint8Array(b) }; FUEL.ok = ""; draw(); }); });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); draw(); if (c.dataset["ctl"] === "turn") (window as unknown as { __refit: () => void }).__refit(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); const late = F.tick().length; if (GATE.tick() || (late && document.activeElement?.getAttribute("data-field") !== "note")) draw(); }, 400);
  const base = Number($("#rig").dataset["width"]) || 400;
  (window as unknown as { __refit: () => void }).__refit = () => { const r = $("#rig"); document.documentElement.style.setProperty("--fit", String(Math.min(1, (r.clientWidth - 8) / (S.turn === "sideways" ? 800 : base)))); };
  addEventListener("resize", () => (window as unknown as { __refit: () => void }).__refit());
  (window as unknown as { __refit: () => void }).__refit();
}
void fitToWidth;
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
