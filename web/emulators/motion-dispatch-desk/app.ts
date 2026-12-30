/** LynkMotion dispatch desk (build section 7B; LOCATION UPDATE, master blueprint section 91, emulator motion.dispatch_desk). The
 *  dispatcher signs in with their own PIN and sees every job on one board. For a waiting job the desk says who could take it,
 *  nearest first, and why each of the others cannot; the dispatcher offers it, takes it back or cancels it, always with a
 *  reason, and settles a clash between a driver's offline mark and the office's decision. A driver's route is planned as an
 *  estimate. The screens run on the real engine (ts/src/dispatchlive.ts LiveDispatch, dsRoute). No position, customer name or
 *  contact is shown or sent: a place is only its area word. Sample data only. */
import { alertNoteHtml } from "../../../ts/src/alertcard.js";
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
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
import { FleetMap } from "../../../ts/src/fleetmap.js";
import type { FmMark, FmShow } from "../../../ts/src/fleetmap.js";
import type { LocPlace } from "../../../ts/src/location.js";
import { MotionRoads, mrStreets } from "../../../ts/src/motionroads.js";
import { MOTION_STREETS } from "../../../ts/src/motionstreets.generated.js";
import { LiveDispatch, dsRoute } from "../../../ts/src/dispatchlive.js";
import type { DsDriver, DsFail, DsJob, DsPlan, DsState } from "../../../ts/src/dispatchlive.js";
import { LiveDispatchDay } from "../../../ts/src/dispatchmore.js";
import type { DmoQuick } from "../../../ts/src/dispatchmore.js";
import { LiveOpenJobs } from "../../../ts/src/dispatchopen.js";
import { LiveDispatchWeek } from "../../../ts/src/dispatchweek.js";
import type { DwkPaper, DwkRow } from "../../../ts/src/dispatchweek.js";
import { LiveFleetWork } from "../../../ts/src/fleetwork.js";
import { LiveMotion } from "../../../ts/src/motionlive.js";
import { MOTION } from "../../../ts/src/motion.generated.js";

declare const DATA: Build & { brand: { body: string } };
type View = "board" | "job" | "route" | "new" | "beside" | "week";
const S: PanelState & { view: View; open: string; who: string; typed: string; msg: string; noteMsg: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "board", open: "", who: "d1", typed: "", msg: "", noteMsg: "", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each dispatcher signs in with their own PIN, so every offer, take-back and cancelling
 *  is tied to a person. 8642 is the manager's sample duress PIN: the desk looks the same but shows no jobs, while the alert
 *  leaves silently. Samples only: a real device keeps a slow salted hash in its encrypted database. */
const STAFF = new StaffLock([
  { person: "m1", name: "Eric", role: "manager", pin: "2580", duress: "8642" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "motion-dispatch-desk", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engine, with sample data
const PEOPLE = [{ id: "o1", role: "owner" }, { id: "m1", role: "manager" }, { id: "d1", role: "driver" }, { id: "d2", role: "driver" }, { id: "d3", role: "driver" }];
const NAME: Record<string, string> = { o1: "Grace", m1: "Eric", d1: "Jean", d2: "Aline", d3: "Paul" };
/** Sample streets of a city centre (ts/src/motionstreets.generated.ts), opened once; every way between two stops follows them. */
const STREETS = mrStreets(MOTION_STREETS, "2026-12-24"), ROADS = new MotionRoads(STREETS.net, "car");
const DEPOT: LocPlace = [-1_293_000, 36_812_000];
/** Where the sample jobs are, by the number a job carries here. */
const SPOT: Record<number, LocPlace> = { 1042: [-1_288_000, 36_820_000], 1043: [-1_283_000, 36_826_000], 1044: [-1_276_000, 36_831_000], 1045: [-1_273_000, 36_816_000], 1046: [-1_298_000, 36_831_000], 1047: [-1_281_000, 36_808_000], 1048: [-1_296_000, 36_822_000] };
/** A sample low bridge on the straightest way out, so the sample shows a high van going round it and a car driving under it. */
const LOW_CM = 210, LOW = ((): LocPlace | null => {
  const line = ROADS.line(DEPOT, SPOT[1044]!), mid = line?.[Math.floor(line.length / 2)], node = mid && [...STREETS.net.nodes.values()].find((n) => n.at[0] === mid[0] && n.at[1] === mid[1]);
  const next = line?.[Math.floor(line.length / 2) + 1], road = node && next && [...STREETS.net.roads.values()].find((r) => [r.a, r.b].includes(node.id) && [r.a, r.b].some((id) => { const at = STREETS.net.nodes.get(id)!.at; return at[0] === next[0] && at[1] === next[1]; }));
  if (!road) return null; road.h_cm = LOW_CM; return [Math.round((mid![0] + next![0]) / 2), Math.round((mid![1] + next![1]) / 2)];
})();
const now = (): number => Math.floor(Date.now() / 1000);
const me = (): string => (GATE.role() === "owner" ? "o1" : "m1");
let D = new LiveDispatch(PEOPLE, now), X = new LiveDispatchDay(D), WEEK = new LiveDispatchWeek(X), F: Record<string, string> = {}, OKAY = "", NUM: Record<string, number> = {}, CREW: DsDriver[] = [];
let OPEN = new LiveOpenJobs(D, X);
const SIZE: Record<string, { h_cm: number }> = { d1: { h_cm: 260 }, d2: { h_cm: 190 } };   // 1048 is a garage 210 cm high: Jean's van is too high for it, Aline's car is not
/** Buses whose round ended and whose seats nobody has looked at in time (ts/src/fleetwork.ts): the desk calls the driver. */
let FLEET = new LiveMotion(PEOPLE, now), BUSES = new LiveFleetWork(FLEET, (c) => c);
function busSample(late: boolean): void {
  FLEET = new LiveMotion(PEOPLE, now); BUSES = new LiveFleetWork(FLEET, (c) => c); if (!late) return;
  const bus = FLEET.addUnit({ name: "Bus 2", kind: "vehicle", by: "m1" }).id!; BUSES.setCode(bus, "K7P-24M", "m1"); BUSES.endRound(bus, "d2"); BUSES.rounds[0]!.ended -= MOTION.work.seats.late_s + 60;
}
function seats(): string {
  BUSES.tick(); if (GATE.limited) return "";
  return BUSES.rounds.filter((r) => r.closed === null && r.told).map((r) => alertNoteHtml(t, { word: "urgent", text: `${FLEET.unit(r.unit)?.name ?? ""} · ${NAME[r.driver] ?? ""}`, how: t("mdd_seats") })).join("");
}
function seed(): void {
  busSample(false);
  D = new LiveDispatch(PEOPLE, now); X = new LiveDispatchDay(D, () => -new Date().getTimezoneOffset() * 60); WEEK = new LiveDispatchWeek(X); F = {}; OKAY = ""; NUM = {};
  CREW = [{ id: "d1", on_duty: true, place: [-1_291_000, 36_814_000], room: 10, skills: [] }, { id: "d2", on_duty: true, place: [-1_285_000, 36_834_000], room: 4, skills: [] }, { id: "d3", on_duty: false, place: null, room: 10, skills: [] }];
  const t0 = now();
  ([[1042, 2], [1043, 1], [1044, 3], [1045, 2], [1046, 1], [1047, 12], [1048, 1]] as const).forEach(([n, load]) => {
    const id = D.add({ ref: `job-${n}`, place: SPOT[n]!, load, stay_s: 300, proof: "code", ...(n === 1045 ? { from: t0, to: t0 + 1800 } : {}), ...(n === 1048 ? { limit: { h_cm: 210 } } : {}), by: "m1" }).id!;
    NUM[id] = n;
  });
  OPEN = new LiveOpenJobs(D, X);
  const [a, b, , , e] = D.jobs.map((j) => j.id);
  D.offer(a!, "d1", "m1"); D.answer(a!, "d1", true);                                   // 1042: Jean has it
  D.offer(b!, "d1", "m1");                                                              // 1043: offered, not answered yet
  D.offer(e!, "d2", "m1"); D.answer(e!, "d2", true); D.mark({ job: e!, driver: "d2", state: "on_the_way" });   // 1046: Aline is on the way
}
/** A sample day that is over: Jean reached the second stop first, was late at another, and made no mark at the last. */
function daySample(): void {
  let c = now() - 4 * 3600; D = new LiveDispatch(PEOPLE, () => c); X = new LiveDispatchDay(D, () => -new Date().getTimezoneOffset() * 60); WEEK = new LiveDispatchWeek(X); NUM = {}; const first = c, ids = [1042, 1043, 1044].map((n) => { const id = D.add({ ref: `job-${n}`, place: SPOT[n]!, proof: "code", by: "m1" }).id!; NUM[id] = n; D.offer(id, "d1", "m1"); D.answer(id, "d1", true); return id; });
  X.agree("m1", "d1", { stops: ids.map((job, i) => ({ job, arrive: first + (i + 1) * 2400, start: 0, leave: 0, late_s: 0, metres: 0 })), metres: 0, late_s: 0, ends: 0, left_out: [], tolls: [], estimate: true });
  OPEN = new LiveOpenJobs(D, X); for (const [i, on, there] of [[1, 600, 2100], [0, 2400, 4500]] as const) { c = first + on; D.mark({ job: ids[i]!, driver: "d1", state: "on_the_way" }); c = first + there; D.mark({ job: ids[i]!, driver: "d1", state: "arrived" }); c += 300; D.mark({ job: ids[i]!, driver: "d1", state: "done", proof: { kind: "code", ok: true } }); }
}
const AREA: Record<number, string> = { 1042: "area_1", 1043: "area_2", 1044: "area_3", 1045: "area_1", 1046: "area_2", 1047: "area_3", 1048: "area_1" };
const job = (): DsJob | undefined => D.job(S.open);
const num = (j: DsJob): string => (NUM[j.id] ? t("mdd_job", { n: NUM[j.id]! }) : j.ref);
/** The places this desk knows by name: the areas of the sample. A place typed as figures shows only as typed by hand. */
const PLACES: readonly (readonly [string, LocPlace])[] = [["area_1", [-1_288_000, 36_820_000]], ["area_2", [-1_283_000, 36_826_000]], ["area_3", [-1_276_000, 36_831_000]]];
const findPlace = (n: string): LocPlace | null => PLACES.find(([k]) => k === n || t(k).toLowerCase() === n.trim().toLowerCase())?.[1] ?? null;
const area = (j: DsJob): string => t(AREA[NUM[j.id] ?? 0] ?? PLACES.find(([, p]) => p.join() === j.place.join())?.[0] ?? "mdd_typed_place");
const km = (metres: number): string => new Intl.NumberFormat(C.locale()).format(Math.round(metres / 100) / 10);
const stateWord = (st: DsState): string => (st === "waiting" ? t("ppl_qu_state_waiting") : st === "offered" ? t("mdd_s_offered") : st === "accepted" ? t("st_accepted") : st === "on_the_way" ? t("mdd_s_on_the_way") : st === "arrived" ? t("mdd_s_arrived") : st === "done" ? t("ppl_at_done") : st === "failed" ? t("st_failed") : t("mdd_cancelled"));
const whyWord = (w: "off_duty" | "no_position" | "skill" | "room" | "asked_already"): string => t(w === "off_duty" ? "mdd_w_off_duty" : w === "no_position" ? "mdd_w_no_position" : w === "skill" ? "mdd_w_skill" : w === "room" ? "mdd_w_room" : "mdd_w_asked");
const reasonWord = (r: string): string => { const f = MOTION.jobs.fail_reasons.find((y) => y === r) as DsFail | undefined; return !f ? r : t(f === "nobody_there" ? "mdd_r_nobody_there" : f === "refused" ? "mdd_r_refused" : f === "address_problem" ? "mdd_r_address_problem" : f === "damaged" ? "mdd_r_damaged" : f === "unit_problem" ? "mdd_r_unit_problem" : "mdd_r_unsafe_place"); };
const PATH: Record<View, string> = { board: "/motion/jobs", job: "/motion/jobs", route: "/motion/routes", new: "/motion/jobs/new", beside: "/motion/routes", week: "/motion/jobs/weekly" };
const shown = (): DsJob[] => (GATE.limited ? [] : D.jobs);

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH[S.view] }),
  entries: (): Entry[] => [{ id: "board", kind: "action", title: t("mdd_board"), act: "view:board" }, { id: "route", kind: "action", title: t("mdd_plan_route"), act: "view:route" }, { id: "new", kind: "action", title: t("mdd_add_job"), act: "view:new" }, { id: "beside", kind: "action", title: t("mdd_beside"), act: "view:beside" }, { id: "week", kind: "action", title: t("mdd_week"), act: "view:week" },
    ...shown().map((j): Entry => ({ id: j.id, kind: "order", title: num(j), subtitle: stateWord(j.state), act: `open:${j.id}` }))],
  account: () => sampleAccount(t, GATE.role() || "manager", ["manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
const jobButton = (j: DsJob): string => `<li><button class="jb" data-act="open:${j.id}"><strong>${esc(num(j))}</strong><span>${esc(area(j))}${j.driver ? ` · ${esc(NAME[j.driver] ?? "")}` : ""}</span><span>${esc(OPEN.isOpen(j.id) ? t("mdd_o_tag") : stateWord(j.state))}</span></button></li>`;
function board(): string {
  const waiting = !S.online && LOG.pending().count ? designedState("sync_pending", t, DATA.statePictures, S.dark, null) : "";
  const all = shown();
  const col = (id: string, title: string, list: DsJob[]): string => `<section class="col" aria-labelledby="c_${id}"><h3 id="c_${id}">${esc(title)} <span>${list.length}</span></h3>${list.length ? `<ul data-order="fixed" data-why="time_size">${list.map(jobButton).join("")}</ul>` : `<p class="sub">${esc(t("mdd_none"))}</p>`}</section>`;
  const duty = GATE.limited ? [] : CREW.filter((d) => d.on_duty);   // the quiet duress view shows nobody
  return `${waiting}<h2>${esc(t("mdd_board"))}</h2>${OKAY ? noticeHtml(t, { level: "success", text: OKAY }) : ""}${seats()}<div class="acts"><button class="primary" data-act="view:new">${esc(t("mdd_add_job"))}</button><button class="secondary" data-act="view:beside">${esc(t("mdd_beside"))}</button><button class="secondary" data-act="view:week">${esc(t("mdd_week"))}</button></div>
    <div class="cols">${col("w", t("ppl_qu_state_waiting"), all.filter((j) => j.state === "waiting"))}${col("o", t("mdd_s_offered"), all.filter((j) => j.state === "offered"))}${col("d", t("mdd_with_driver"), all.filter((j) => ["accepted", "on_the_way", "arrived"].includes(j.state)))}${col("f", t("mdd_finished"), all.filter((j) => ["done", "failed", "cancelled"].includes(j.state)))}</div>
    ${duty.length ? `<section class="card" aria-labelledby="c_dr"><h3 id="c_dr">${esc(t("mdd_drivers"))}</h3>${duty.map((d) => `<div class="row"><div><strong>${esc(NAME[d.id] ?? "")}</strong><span class="sub">${esc(t("mdd_jobs"))}: ${D.open(d.id).length}</span></div></div>${early(d.id)}`).join("")}
      <div class="acts"><button class="secondary" data-act="view:route">${esc(t("mdd_plan_route"))}</button></div></section>` : ""}`;
}
/** A stop made before an earlier one of the plan: what is still to do, never as a mistake. */
function early(d: string): string { const x = GATE.limited ? null : OPEN.ahead(me(), d); return x ? noticeHtml(t, { level: "info", text: t("mdd_o_before", { name: NAME[d] ?? "", list: x.still.map((i) => num(D.job(i)!)).join(", ") }) }) : ""; }
function detail(j: DsJob): string {
  const st = j.state, sug = st === "waiting" && !j.clash ? D.suggest(j.id, CREW) : null;
  const moves = MOTION.jobs.moves[st] as readonly string[];
  const who = sug ? `<section class="card" aria-labelledby="c_who"><h3 id="c_who">${esc(t("mdd_who"))}</h3>${sug.can.map((c) => `<div class="row"><div><strong>${esc(NAME[c.driver] ?? "")}</strong><span class="sub">${esc(t("mdd_away", { n: km(c.metres), m: c.open }))}</span></div><button class="primary" data-act="offer:${c.driver}">${esc(t("mdd_offer_to", { name: NAME[c.driver] ?? "" }))}</button></div>`).join("")}
      ${sug.cannot.length ? `<h3>${esc(t("mdd_cannot"))}</h3>${sug.cannot.map((c) => `<div class="row"><div><strong>${esc(NAME[c.driver] ?? "")}</strong><span class="sub">${esc(whyWord(c.why))}</span></div></div>`).join("")}` : ""}</section>` : "";
  const offered = st === "offered" && j.driver ? noticeHtml(t, { level: "info", text: t("mdd_offered_wait", { name: NAME[j.driver] ?? "" }) }) : "";
  const clash = j.clash ? `${alertNoteHtml(t, { word: "please_check", text: t("mdd_clash"), how: `${NAME[j.clash.by] ?? ""}: ${stateWord(j.clash.state)}` })}` : "";
  const can = j.clash || moves.includes("waiting") || moves.includes("cancelled");
  const reason = can ? `<label class="field" for="jobReason"><span>${esc(t("mdd_reason"))}</span><input id="jobReason" data-field="reason" value="${esc(S.typed)}" placeholder="${esc(t("mdd_reason_hint"))}" autocomplete="off"></label>` : "";
  const acts = j.clash ? `<button class="primary" data-act="settle:driver" data-saves>${esc(t("mdd_keep_driver"))}</button><button class="secondary" data-act="settle:office" data-saves>${esc(t("mdd_keep_office"))}</button>`
    : `${moves.includes("waiting") && st !== "waiting" ? `<button class="secondary" data-act="change:waiting" data-saves>${esc(t("mdd_take_back"))}</button>` : ""}${moves.includes("cancelled") ? `<button class="secondary" data-act="change:cancelled" data-saves>${esc(t("mdd_cancel_job"))}</button>` : ""}`;
  const log = `<section class="card" aria-labelledby="c_log"><h3 id="c_log">${esc(t("ppl_qu_history"))}</h3>${[...j.log].reverse().map((l) => `<div class="row"><div><strong>${esc(stateWord(l.state))}</strong><span class="sub">${esc(C.clock(l.t * 1000))}${NAME[l.by] ? ` · ${esc(NAME[l.by] ?? "")}` : ""}${l.note ? ` · ${esc(reasonWord(l.note))}` : ""}</span></div></div>`).join("")}</section>`;
  return `${backLink()}<h2>${esc(num(j))}</h2><p>${esc(area(j))}${j.driver ? ` · ${esc(NAME[j.driver] ?? "")}` : ""}</p><p><span class="tag">${esc(stateWord(st))}</span></p>
    ${clash}${offered}${st === "waiting" && !j.clash ? `${OPEN.isOpen(j.id) ? `<p role="status">${esc(t("mdd_o_note"))}</p>` : ""}<div class="acts"><button class="secondary" data-act="share:${OPEN.isOpen(j.id) ? "off" : "on"}">${esc(t(OPEN.isOpen(j.id) ? "mdd_o_stop" : "mdd_o_share"))}</button></div>` : ""}${who}${S.msg ? noticeHtml(t, { level: "error", text: S.msg, field: "jobReason", how: t("mdd_reason_how") }) : ""}${reason}${acts ? `<div class="acts">${acts}</div>` : ""}${tasks(j)}${notes(j)}${papers(j)}${log}`;
}
/** The tasks of a job as its driver ticked them, and the list a dispatcher may still put on it. */
function tasks(j: DsJob): string {
  const l = WEEK.tasks[j.id]?.items ?? [], may = !["done", "cancelled", "failed"].includes(j.state) && !l.some((x) => x.done) && WEEK.lists.length > 0; if (!l.length && !may) return ""; if (may && !WEEK.lists.some((x) => x.id === F["give"])) F["give"] = WEEK.lists[0]!.id;
  return `<section class="card" aria-labelledby="c_tasks"><h3 id="c_tasks">${esc(t("mdd_tl_tasks"))}</h3>${l.map((x) => `<div class="row"><div><strong dir="auto">${esc(x.text)}</strong><span class="sub">${esc(x.done ? t("mdd_tl_ticked", { time: C.clock(x.done.t * 1000) }) : t("mdd_tl_open"))}</span></div>${x.must ? `<span class="tag">${esc(t("mdd_tl_needed"))}</span>` : ""}</div>`).join("")}${may ? `${choose("give", "mdd_wk_list", WEEK.lists.map((x): [string, string] => [x.id, x.name]))}<div class="acts"><button class="secondary" data-act="give">${esc(t("mdd_tl_give"))}</button></div>` : ""}</section>`;
}
const PAPER: Record<DwkPaper, string> = { delivery_note: "mdd_pk_delivery_note", receipt: "mdd_pk_receipt", damage: "mdd_pk_damage", other: "mdd_pk_other" };
function papers(j: DsJob): string { if (!j.driver) return ""; const l = WEEK.read(me(), j.id); return `<section class="card" aria-labelledby="c_papers"><h3 id="c_papers">${esc(t("mdd_papers"))}</h3>${l.map((p) => `<div class="row"><div><strong>${esc(t(PAPER[p.kind]))}</strong><span class="sub"><bdi>${esc(p.name)}</bdi> · ${esc(C.clock(p.t * 1000))}</span></div></div>`).join("") || `<p class="sub">${esc(t("mdd_papers_none"))}</p>`}</section>`; }
const choose = (k: string, label: string, o: readonly (readonly [string, string])[]): string => `<label class="field" for="n_${k}"><span>${esc(t(label))}</span><select id="n_${k}" data-field="f:${k}">${o.map(([v, w]) => `<option value="${esc(v)}"${v === (F[k] ?? o[0]?.[0]) ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></label>`;
/** Jobs that come back on the same days, and the task lists they may carry (ts/src/dispatchweek.ts). Nothing is made by itself. */
function week(): string {
  const name = (n: number): string => new Intl.DateTimeFormat(C.locale(), { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, n))), due = new Set(WEEK.due().map((p) => p.id)), day = X.day(), num1 = (n: number): string => new Intl.NumberFormat(C.locale()).format(n);
  const line = (k: string, label: string, eg: string): string => `<label class="field" for="n_${k}"><span>${esc(t(label))}</span><input id="n_${k}" data-field="f:${k}" maxlength="80" value="${esc(F[k] ?? "")}" placeholder="${esc(t(eg))}" autocomplete="off"></label>`, many = (k: string, label: string, eg: string): string => `<label class="field" for="n_${k}"><span>${esc(t(label))}</span><textarea id="n_${k}" rows="3" data-draft data-field="f:${k}" placeholder="${esc(eg)}">${esc(F[k] ?? "")}</textarea></label>`;
  const plans = WEEK.plans.map((p) => `<div class="row"><div><strong dir="auto">${esc(p.name)}</strong><span class="sub">${esc([p.days.map(name).join(", "), t("mdd_wk_jobs", { n: num1(p.rows.length) }), p.driver ? NAME[p.driver] ?? "" : t("mdd_wk_nobody")].join(" · "))}</span></div>${p.made.includes(day) ? `<span class="tag">${esc(t("mdd_wk_done"))}</span>` : ""}</div><div class="acts">${due.has(p.id) ? `<button class="primary" data-act="make:${p.id}">${esc(t("mdd_wk_make"))}</button>` : ""}<button class="secondary" data-act="pdrop:${p.id}">${esc(t("mdd_wk_remove"))}</button></div>`).join("");
  const lists = WEEK.lists.map((l) => `<div class="row"><div><strong dir="auto">${esc(l.name)}</strong><span class="sub" dir="auto">${esc(l.items.map((x) => x.text).join(", "))}</span></div></div><div class="acts"><button class="secondary" data-act="ldrop:${l.id}">${esc(t("mdd_wk_remove"))}</button></div>`).join("");
  return `${backLink()}<h2>${esc(t("mdd_week"))}</h2>${OKAY ? noticeHtml(t, { level: "success", text: OKAY }) : ""}${S.msg ? noticeHtml(t, { level: "error", text: S.msg, how: t("fd_type_again") }) : ""}${plans ? `<section class="card" aria-label="${esc(t("mdd_week"))}">${plans}</section>` : ""}
    <section class="card" aria-labelledby="c_wk"><h3 id="c_wk">${esc(t("mdd_wk_new"))}</h3>${line("wname", "mdd_wk_name", "mdd_wk_name_eg")}<fieldset class="days"><legend>${esc(t("mdd_wk_days"))}</legend>${[1, 2, 3, 4, 5, 6, 7].map((n) => `<label><input type="checkbox" data-field="f:wd${n}"${F[`wd${n}`] === "1" ? " checked" : ""}><span>${esc(name(n))}</span></label>`).join("")}</fieldset><div class="pair">${choose("wdriver", "mdd_wk_driver", [["", t("mdd_wk_nobody")], ...CREW.map((c): [string, string] => [c.id, NAME[c.id] ?? ""])])}${choose("wlist", "mdd_wk_list", [["", t("mdd_wk_nolist")], ...WEEK.lists.map((l): [string, string] => [l.id, l.name])])}</div><p class="sub">${esc(t("mdd_paste_note"))}</p>${BAD.map((b) => `<p>${esc(t("mdd_row", { n: b.row, why: t(WHY[b.why] ?? "mdd_w_ref") }))}</p>`).join("")}${many("wrows", "mdd_rows", `${t("mdd_ref_eg")}; ${t("area_1")}; 09:00; 11:30; 2`)}<div class="acts"><button class="primary" data-act="padd" data-saves>${esc(t("mdd_wk_save"))}</button></div></section>
    <section class="card" aria-labelledby="c_tl"><h3 id="c_tl">${esc(t("mdd_tl_lists"))}</h3>${lists}${line("lname", "mdd_tl_name", "mdd_tl_name_eg")}${many("lmust", "mdd_tl_must", t("mdd_tl_must_eg"))}${many("lmay", "mdd_tl_may", t("mdd_tl_may_eg"))}<div class="acts"><button class="secondary" data-act="ladd" data-saves>${esc(t("mdd_tl_save"))}</button></div></section>`;
}
const WWHY: Record<string, string> = { name_missing: "mdd_w_name", name_taken: "mdd_w_name", days: "mdd_w_days", no_items: "mdd_w_items", in_use: "mdd_w_used", contact: "mdd_n_w_contact", window: "mdd_w_time" };
const wsay = (r: { ok: boolean; why?: string }, good: string): boolean => { if (r.ok) { S.msg = ""; OKAY = good; } else S.msg = t(WWHY[r.why ?? ""] ?? "mdd_w_ref"); return r.ok; };
/** The rows of a weekly plan: read by the same rule as pasted jobs, with their times kept as minutes of the day. */
function weekRows(): DwkRow[] { const s = X.start(), out: DwkRow[] = []; BAD = []; (F["wrows"] ?? "").split(/\r?\n/).filter((x) => x.trim()).forEach((l, i) => { const [ref = "", place = "", from = "", to = "", load = ""] = l.split(l.includes("\t") ? "\t" : /[;؛；]/), r = X.read({ ref, place, from, to, load }, findPlace); if ("why" in r) BAD.push({ row: i + 1, why: r.why }); else out.push({ ref: r.ref, place: r.place, from: r.from === undefined ? null : (r.from - s) / 60, to: r.to === undefined ? null : (r.to - s) / 60, load: r.load ?? 0 }); }); return out; }
const QUICK: Record<DmoQuick, string> = { late: "mdd_n_q_late", road_closed: "mdd_n_q_road_closed", cannot_find: "mdd_n_q_cannot_find", call_me: "mdd_n_q_call_me", understood: "mdd_n_q_understood" };
/** Notes on a job, read by its driver and the office only (ts/src/dispatchmore.ts): never a chat, never a customer's contact. */
function notes(j: DsJob): string {
  if (!j.driver) return ""; const l = X.read_notes(me(), j.id);
  return `<section class="card" aria-labelledby="c_notes"><h3 id="c_notes">${esc(t("mdd_notes"))}</h3><p class="sub">${esc(t("mdd_note_rule"))}</p>${l.map((n) => `<div class="row"><div><strong dir="auto">${esc(n.quick ? t(QUICK[n.quick]) : n.text)}</strong><span class="sub">${esc(NAME[n.by] ?? "")} · ${esc(C.clock(n.t * 1000))}</span></div></div>`).join("")}
    ${S.noteMsg ? noticeHtml(t, { level: "error", text: S.noteMsg, field: "jobNote", how: t("fd_type_again") }) : ""}<label class="field" for="jobNote"><span>${esc(t("mdd_n_write"))}</span><input id="jobNote" data-field="f:note" maxlength="200" value="${esc(F["note"] ?? "")}" placeholder="${esc(t("mdd_note_eg"))}" autocomplete="off"></label>
    <div class="acts"><button class="secondary" data-act="note" data-saves>${esc(t("mdd_n_send"))}</button><button class="secondary" data-act="quick:understood">${esc(t("mdd_n_q_understood"))}</button></div></section>`;
}
const WHY: Record<string, string> = { ref_missing: "mdd_w_ref", already_there: "mdd_w_ref", place: "mdd_w_place", time: "mdd_w_time", window: "mdd_w_time", not_whole: "mdd_w_load", contact: "mdd_n_w_contact", too_many: "mdd_w_ref" };
function adding(): string {
  const box = (k: string, label: string, eg: string, mode = "text"): string => `<label class="field" for="n_${k}"><span>${esc(t(label))}</span><input id="n_${k}" data-field="f:${k}" inputmode="${mode}" value="${esc(F[k] ?? "")}" placeholder="${esc(eg)}" autocomplete="off"></label>`, own = F["place"] === "own";
  return `${backLink()}<h2>${esc(t("mdd_add_job"))}</h2>${S.msg ? noticeHtml(t, { level: "error", text: S.msg, how: t("fd_type_again") }) : ""}<section class="card" aria-label="${esc(t("mdd_add_job"))}">${box("ref", "mdd_ref", t("mdd_ref_eg"))}
    <label class="field" for="n_place"><span>${esc(t("mdd_place"))}</span><select id="n_place" data-field="f:place">${[...PLACES.map(([k]): [string, string] => [k, t(k)]), ["own", t("mdd_typed_place")] as [string, string]].map(([k, w]) => `<option value="${k}"${k === (F["place"] ?? "area_1") ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></label>${own ? box("at", "mdd_coords", "-1.28638, 36.81722") : ""}
    <div class="pair">${box("from", "mdd_from", "09:00")}${box("to", "mdd_to", "11:30")}</div>${box("load", "mdd_load", "2", "numeric")}<div class="acts"><button class="primary" data-act="addjob" data-saves>${esc(t("mdd_add_job"))}</button></div></section>
    <section class="card" aria-labelledby="c_paste"><h3 id="c_paste">${esc(t("mdd_paste"))}</h3><p class="sub">${esc(t("mdd_paste_note"))}</p>${BAD.map((b) => `<p>${esc(t("mdd_row", { n: b.row, why: t(WHY[b.why] ?? "mdd_w_ref") }))}</p>`).join("")}<label class="field" for="n_many"><span>${esc(t("mdd_rows"))}</span><textarea id="n_many" rows="4" data-draft data-field="f:many" placeholder="${esc(`${t("mdd_ref_eg")}; ${t("area_1")}; 09:00; 11:30; 2`)}">${esc(F["many"] ?? "")}</textarea></label><div class="acts"><button class="secondary" data-act="addmany" data-saves>${esc(t("mdd_add_all"))}</button></div></section>`;
}
let BAD: { row: number; why: string }[] = [];
/** The plan that was kept, beside the driver's own marks: a stop without a mark is not known, and nobody gets a score. */
function besideView(): string {
  const b = GATE.limited ? null : X.beside(me(), S.who), at = (s: number): string => C.clock(s * 1000), n = (x: number): string => new Intl.NumberFormat(C.locale()).format(x);
  return `${backLink()}<h2>${esc(t("mdd_beside"))}</h2><div class="acts" role="group" aria-label="${esc(t("mdd_drivers"))}">${(GATE.limited ? [] : CREW.filter((d) => d.on_duty)).map((d) => `<button class="secondary" data-act="who:${d.id}" aria-pressed="${S.who === d.id}">${esc(NAME[d.id] ?? "")}</button>`).join("")}</div>${early(S.who)}${b ? `<section class="card" aria-labelledby="c_bes"><h3 id="c_bes">${esc(t("mdd_ontime", { n: n(b.on_time), all: n(b.known) }))}</h3>${b.rows.map((r) => { const m = r.differs_s === null ? 0 : Math.round(r.differs_s / 60); return `<div class="row"><div><strong>${esc(num(D.job(r.job)!))}</strong><span class="sub">${esc([r.planned === null ? t("mdd_extra") : t("mdd_planned", { time: at(r.planned) }), r.came === null ? t("mdd_unknown") : t("mdd_came", { time: at(r.came) })].join(" · "))}</span></div>${m ? `<span class="tag">${esc(t(m > 0 ? "mdd_later" : "mdd_earlier", { n: n(Math.abs(m)) }))}</span>` : ""}</div>`; }).join("")}</section>` : `<p>${esc(t("mdd_noplan"))}</p><div class="acts"><button class="primary" data-act="view:route">${esc(t("mdd_plan_route"))}</button></div>`}`;
}
function plan(): DsPlan | null {
  const d = CREW.find((x) => x.id === S.who && x.on_duty && x.place);
  if (!d || GATE.limited) return null;
  const carrying = D.open(d.id).reduce((s, x) => s + x.load, 0);
  return dsRoute({ start: d.place!, leave: now(), speed: "vehicle", size: SIZE[d.id] ?? {}, road: ROADS.way, room: d.room - carrying, hours_s: 8 * 3600, back: DEPOT, stops: D.jobs.filter((j) => j.state === "waiting").map((j) => ({ id: j.id, place: j.place, from: j.from, to: j.to, stay_s: j.stay_s, load: j.load, ...(j.limit ? { limit: j.limit } : {}) })) });
}
const metre = (cm: number): string => new Intl.NumberFormat(C.locale(), { minimumFractionDigits: 1 }).format(cm / 100);
const MAP = new FleetMap({ t: (k, v) => t(k, v), all: () => t("mdd_all"), dark: () => S.dark, locale: () => C.locale(), home: () => ({ country: C.pack().sample ? "" : C.pack().code, zone: C.pack().tz }) });
/** The planned way on LynkMap: the driver, each stop by its place in the order, the depot, and the roads this vehicle may use between them. */
function onMap(p: DsPlan): FmShow {
  const d = CREW.find((x) => x.id === S.who)!, size = SIZE[d.id] ?? {}, spots = [d.place!, ...p.stops.map((s) => D.job(s.job)!.place), DEPOT], line: LocPlace[] = [], at = now();
  spots.slice(1).forEach((b, i) => line.push(...(ROADS.line(spots[i]!, b, size, at) ?? [])));
  const marks: FmMark[] = [{ id: "depot", at: DEPOT, text: "A", look: "word" }, { id: "who", at: d.place!, text: (NAME[d.id] ?? "").slice(0, 1), look: "moving" }, ...p.stops.map((s, i): FmMark => ({ id: s.job, at: D.job(s.job)!.place, text: new Intl.NumberFormat(C.locale()).format(i + 1), look: "still" }))];
  if (LOW) marks.push({ id: "low", at: LOW, text: metre(LOW_CM), look: "word" });
  return { key: `${S.who}/${p.stops.map((s) => s.job).join()}`, label: `${t("mdd_route")}. ${p.stops.map((s, i) => `${i + 1}: ${num(D.job(s.job)!)}`).join(". ")}`, marks, route: line, fit: line.length ? line : [DEPOT, d.place!] };
}
function route(): string {
  const p = plan(), duty = CREW.filter((d) => d.on_duty);
  const pick = `<div class="acts" role="group" aria-label="${esc(t("mdd_drivers"))}">${duty.map((d) => `<button class="secondary" data-act="who:${d.id}" aria-pressed="${S.who === d.id}">${esc(NAME[d.id] ?? "")}</button>`).join("")}</div>`;
  const stops = p && p.stops.length ? `<ol data-order="fixed" data-why="steps">${p.stops.map((s) => { const j = D.job(s.job)!; return `<li class="row"><div><strong>${esc(num(j))}</strong><span class="sub">${esc(area(j))} · ${esc(t("mdd_stop_line", { time: C.clock(s.arrive * 1000), n: km(s.metres) }))}</span></div>${s.late_s ? `<span class="tag">${esc(t("mdd_late_by", { n: Math.ceil(s.late_s / 60) }))}</span>` : ""}</li>`; }).join("")}</ol><p><strong>${esc(t("mdd_total", { n: km(p.metres), time: C.clock(p.ends * 1000) }))}</strong></p>` : `<p class="sub">${esc(t("mdd_none"))}</p>`;
  const left = p && p.left_out.length ? `<section class="card" aria-labelledby="c_left"><h3 id="c_left">${esc(t("mdd_left_out"))}</h3>${p.left_out.map((l) => `<div class="row"><div><strong>${esc(num(D.job(l.job)!))}</strong><span class="sub">${esc(t({ load: "mdd_left_load", hours: "mdd_left_hours", too_many: "mdd_left_hours", size: "mdd_left_size", no_road: "mdd_left_road" }[l.why]))}</span></div></div>`).join("")}</section>` : "";
  return `${backLink()}<h2>${esc(t("mdd_route"))}</h2>${noticeHtml(t, { level: "info", text: t("mdd_route_note") })}${OKAY ? noticeHtml(t, { level: "success", text: OKAY }) : ""}${S.msg ? noticeHtml(t, { level: "info", text: S.msg }) : ""}${pick}${p?.stops.length ? `<div class="acts"><button class="primary" data-act="agree">${esc(t("mdd_agree"))}</button><button class="secondary" data-act="view:beside">${esc(t("mdd_beside"))}</button></div>` : ""}<section class="card" aria-label="${esc(t("ppl_estimate"))}"><p><span class="tag">${esc(t("ppl_estimate"))}</span></p>${p ? `<div data-map></div><p class="sub">${esc([...(SIZE[S.who] ? [t("mdd_size", { h: metre(SIZE[S.who]!.h_cm) })] : []), ...(LOW ? [t("mdd_low", { h: metre(LOW_CM) })] : [])].join(" "))}</p>` : ""}${stops}</section>${left}`;
}

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "motion.dispatch_desk", "Dispatch desk", { short_side: 768, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** The desk is a tablet with a touch screen, or with keys and no touch (catalog/devices.v1.json: the tablet); the panel chooses. */
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the board, an open job and the route; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH[S.view], step: S.view === "job" ? "job" : undefined } : null),
    state: S, keys: ["view", "open", "who"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function back(): void { S.msg = ""; S.typed = ""; if (TRAIL?.canBack()) TRAIL.back(); else { S.view = "board"; S.open = ""; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-motion")}</span><strong>${esc(t("mdd_board"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures); const j = job();
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${S.view === "new" && !GATE.limited ? adding() : S.view === "beside" ? besideView() : S.view === "week" && !GATE.limited ? week() : S.view === "route" ? route() : S.view === "job" && j ? detail(j) : board()}</div>${DSH.overlay()}`;
    const slot = el.querySelector<HTMLElement>("[data-map]"), p = slot && plan(); if (slot && p) MAP.show(slot, onMap(p)); }
  $("#mark").innerHTML = DATA.brand.body;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function act(a: string): void {
  if (GATE.act(a)) return;
  const [k = "", v = ""] = a.split(":"); const j = job();
  if (k !== "who") { OKAY = ""; S.noteMsg = ""; }
  if (k === "view") { S.view = v === "route" || v === "new" || v === "beside" || v === "week" ? v : "board"; S.open = ""; S.msg = ""; S.typed = ""; BAD = []; }
  else if (k === "addjob" && !GATE.limited) { const r = X.read({ ref: F["ref"] ?? "", place: F["place"] === "own" ? F["at"] ?? "" : F["place"] ?? "area_1", from: F["from"] ?? "", to: F["to"] ?? "", load: F["load"] ?? "" }, findPlace), p = "why" in r ? { ok: false, why: r.why, id: "" } : X.put(me(), r); if (p.ok) { F = {}; S.msg = ""; S.view = "job"; S.open = p.id!; } else S.msg = t(WHY[p.why ?? ""] ?? "mdd_w_ref"); }
  else if (k === "addmany" && !GATE.limited) { const r = X.paste(me(), F["many"] ?? "", findPlace); BAD = r.bad.filter((b) => b.row); S.msg = r.ok || BAD.length ? "" : t("mdd_w_ref"); if (r.ok) { F = {}; OKAY = t("mdd_added", { n: r.put.length }); S.view = "board"; } }
  else if (k === "padd" && !GATE.limited) { const rows = weekRows(); if (BAD.length) S.msg = ""; else if (wsay(WEEK.addPlan(me(), { name: F["wname"] ?? "", days: [1, 2, 3, 4, 5, 6, 7].filter((n) => F[`wd${n}`] === "1"), driver: F["wdriver"] || null, list: F["wlist"] || null, rows }), "")) F = {}; }
  else if (k === "make" && !GATE.limited) wsay(WEEK.make(me(), v), t("mdd_wk_made"));
  else if (k === "pdrop" && !GATE.limited) wsay(WEEK.dropPlan(me(), v), "");
  else if (k === "ldrop" && !GATE.limited) wsay(WEEK.dropList(me(), v), "");
  else if (k === "ladd" && !GATE.limited) { const l = (x: string, must: boolean): { text: string; must: boolean }[] => (F[x] ?? "").split(/\r?\n/).map((text) => ({ text, must })); if (wsay(WEEK.addList(me(), F["lname"] ?? "", [...l("lmust", true), ...l("lmay", false)]), "")) F["lname"] = F["lmust"] = F["lmay"] = ""; }
  else if (k === "give" && j && !GATE.limited) wsay(WEEK.give(me(), j.id, F["give"] ?? ""), "");
  else if (k === "agree" && !GATE.limited) { const p = plan(), r = p ? X.agree(me(), S.who, p) : null; if (r?.ok) OKAY = t("mdd_agreed"); else S.msg = t("mdd_started"); }
  else if ((k === "note" || k === "quick") && j && !GATE.limited) { const r = X.say(me(), j.id, k === "quick" ? { quick: v as DmoQuick } : { text: F["note"] ?? "" }); if (r.ok) F["note"] = ""; else S.noteMsg = t(r.why === "contact" ? "mdd_n_w_contact" : "mdd_n_write"); }
  else if (k === "open") { const ok = shown().some((y) => y.id === v); S.open = ok ? v : ""; S.view = ok ? "job" : "board"; S.typed = ""; S.msg = ""; }
  else if (k === "back") { back(); return; }
  else if (k === "who") { if (CREW.some((d) => d.id === v && d.on_duty)) S.who = v; }
  else if (k === "share" && j && !GATE.limited) OPEN.share(me(), j.id, v === "on");
  else if (k === "offer" && j && !GATE.limited) { D.offer(j.id, v, me()); S.msg = ""; }
  else if ((k === "change" || k === "settle") && j && !GATE.limited) {
    const r = k === "change" ? D.change(j.id, v === "cancelled" ? "cancelled" : "waiting", me(), S.typed) : D.settle(j.id, v === "driver" ? "driver" : "office", me(), S.typed);
    if (r.ok) { S.typed = ""; S.msg = ""; } else if (r.why === "reason_missing") S.msg = t("mdd_reason_need");
  }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "board", "open", "waiting", "offered", "with_driver", "no_reason", "clash", "failed", "route", "seats", "add", "add_wrong", "agreed", "beside", "notes", "week", "week_wrong", "tasks"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); S.view = "board"; S.open = ""; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); if (k === "seats") busSample(true); S.msg = ""; S.typed = ""; S.open = ""; S.who = "d1"; S.view = k === "route" || k === "agreed" ? "route" : k === "add" || k === "add_wrong" ? "new" : k === "beside" ? "beside" : k === "week" || k === "week_wrong" ? "week" : "board";
      const [a, b, c, , e] = D.jobs.map((x) => x.id);
      if (k === "add_wrong") { F = { ref: "2051", place: "own", at: "north", many: `A1; ${t("area_1")}; 09:00; 11:00; 2\nA2; ?; 9; ; ` }; S.msg = t("mdd_w_place"); BAD = X.paste("m1", F["many"]!, findPlace).bad; }
      if (k === "agreed") { const p = plan(); if (p) X.agree("m1", "d1", p); OKAY = t("mdd_agreed"); }
      if (k === "open") { const w = D.jobs.find((j) => j.state === "waiting")!; OPEN.share("m1", w.id, true); }
      if (k === "beside") daySample();
      if (k === "week" || k === "week_wrong" || k === "tasks") { const l = WEEK.addList("m1", t("mdd_tl_name_eg"), [{ text: t("mdd_tl_must_eg"), must: true }, { text: t("mdd_tl_may_eg"), must: false }]).id!; WEEK.addPlan("m1", { name: t("mdd_wk_name_eg"), days: [1, 2, 3, 4, 5, 6, 7], driver: "d1", list: l, rows: [{ ref: "A1", place: PLACES[0]![1], from: 540, to: 690, load: 2 }, { ref: "A2", place: PLACES[2]![1], from: null, to: null, load: 0 }] });
        if (k === "week_wrong") { F = { wname: t("mdd_wk_name_eg"), wrows: `B1; ${t("area_1")}; 09:00; 11:00; 2\nB2; ?; 9; ; ` }; weekRows(); S.msg = t("mdd_w_name"); }
        if (k === "tasks") { WEEK.give("m1", a!, l); D.mark({ job: a!, driver: "d1", state: "on_the_way" }); D.mark({ job: a!, driver: "d1", state: "arrived" }); WEEK.tick("d1", a!, 0); WEEK.send("d1", a!, { kind: "delivery_note", name: "IMG_2051.jpg", data: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), sha: "sample" }); S.view = "job"; S.open = a!; } }
      if (k === "notes") { X.say("d1", a!, { quick: "road_closed" }); X.say("m1", a!, { text: t("mdd_note_eg") }); S.view = "job"; S.open = a!; }
      if (k === "waiting") { S.view = "job"; S.open = c!; }
      if (k === "offered") { S.view = "job"; S.open = b!; }
      if (k === "with_driver") { S.view = "job"; S.open = a!; }
      if (k === "no_reason") { S.view = "job"; S.open = a!; S.msg = t("mdd_reason_need"); }
      if (k === "clash") { D.change(a!, "waiting", "m1", t("mdd_reason_hint")); D.mark({ job: a!, driver: "d1", state: "on_the_way" }); S.view = "job"; S.open = a!; }
      if (k === "failed") { D.mark({ job: e!, driver: "d2", state: "failed", reason: "nobody_there" }); S.view = "job"; S.open = e!; }
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; if (el.dataset["field"] === "reason") S.typed = plain(el.value).slice(0, 200); const f = el.dataset["field"] ?? ""; if (f.startsWith("f:wd")) F[f.slice(2)] = el.checked ? "1" : ""; else if (f.startsWith("f:")) { F[f.slice(2)] = el.tagName === "TEXTAREA" ? el.value.slice(0, 20_000) : plain(el.value).slice(0, 200); if (f === "f:place") draw(); } });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); const typing = document.activeElement?.hasAttribute("data-field"); if (GATE.tick() || (!typing && D.tick().length)) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
