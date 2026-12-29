/** The LynkCCTV monitoring desk (LynkCCTV's external side; build section 9; CCTV UPDATE, master blueprint section 89, emulator
 *  cctv.monitoring_desk): a security company watches for its clients. It sees only the cameras and alarms each owner opened to it. One
 *  operator has an alarm at a time, looks first, calls the owner's people in the owner's order and writes what it was. The real engine is
 *  ts/src/cammonitor.ts LiveMonitoring. The pictures are drawings, never photos of anybody. Sample data only. */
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
import { AlertBell, alertNoteHtml, alertRing } from "../../../ts/src/alertcard.js";
import { feelFor } from "../../../ts/src/notify.js";
import { cnWord } from "../../../ts/src/camanswer.js";
import type { CaAlarm } from "../../../ts/src/camalarmlive.js";
import { LiveMonitoring, type MdCase, type MdClient } from "../../../ts/src/cammonitor.js";
import { camPictureHtml, cvAlarm, cvWhat, type CvLook } from "../../../ts/src/camview.js";
import { CCTV_RULES } from "../../../ts/src/cctv.generated.js";
import { camSample, type CamSample } from "../../../ts/src/camsample.js";

declare const DATA: Build & { brand: { body: string } };
const MON_VIEWS = ["now", "clients"] as const, MON_WORD = { now: "ga_r_now", clients: "cv_m_clients" } as const;
const S: PanelState & { view: string; camera: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "now", camera: "", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so every look and every answer is theirs. 8642 is the
 *  sample duress PIN: the screen looks the same but shows no clients, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "g1", name: "Paul", role: "guard", pin: "1357", duress: "8642" },
  { person: "g2", name: "Noa", role: "guard", pin: "2468" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "cctv-monitor", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engine, with two sample clients of a sample security company
const H = 3600, PEOPLE_: Record<string, string> = { g1: "Paul", g2: "Noa", m1: "Eric" };
const now = (): number => Math.floor(Date.now() / 1000), me = (): string => GATE.me()?.person ?? "";
const PATH = "/external/cctv/monitoring", num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n), clock = (n: number): string => C.clock(n * 1000);
const L: CvLook = { t, esc, icon: (id) => icon(id), clock };
const F = { note: "", outcome: "", msg: "", how: "", field: "", done: "" };
let SHOP: CamSample = camSample(""), MARKET: CamSample = camSample(""), M: LiveMonitoring = desk();
function clear(): void { F.note = ""; F.outcome = ""; F.msg = ""; F.how = ""; F.field = ""; }
/** Each owner opened some cameras to the company, for a month. The market agreed that the company sends its own guard. */
function desk(): LiveMonitoring {
  const open = (w: CamSample, cameras: string[]): void => { w.watch.open({ who: "watchers", kind: "monitoring", cameras, alarms: true, until: now() + 30 * 24 * H }, "o1"); };
  open(SHOP, [SHOP.cam["yard"]!, SHOP.cam["door"]!]); open(MARKET, [MARKET.cam["door"]!, MARKET.cam["floor"]!]); MARKET.alarms.panic(MARKET.site, "c1", MARKET.cam["door"]!);
  return new LiveMonitoring("watchers", [{ id: "g1", role: "operator" }, { id: "g2", role: "operator" }, { id: "m1", role: "lead" }], [{ id: "k1", name: "Corner Shop", watch: SHOP.watch, call: ["Grace", "Kofi"], guard: false }, { id: "k2", name: "Harbour Market", watch: MARKET.watch, call: ["Ama", "Lina"], guard: true }], now);
}
function seed(): void { SHOP = camSample(""); MARKET = camSample(""); M = desk(); clear(); F.done = ""; }
const works = (k: MdClient): CamSample => (k.id === "k1" ? SHOP : MARKET);
const place = (k: MdClient, a: CaAlarm): string => t(k.watch.a.c.camera(a.camera!)?.name ?? "");
const live = (): string => JSON.stringify([M.open().map((o) => [o.client.id, o.alarm.id, o.over, Math.floor((now() - o.alarm.t) / 60)]), M.cases.map((c) => [c.by, c.looked, c.calls.length, c.sent, !!c.done])]);
const BELL = new AlertBell();
function ring(): void {
  if (!GATE.open || GATE.limited) return;
  const s = BELL.due(M.open().map((o) => { const k = M.case_(o.client.id, o.alarm.id); return { id: `${o.client.id}:${o.alarm.id}`, word: cnWord(o.alarm), st: { state: k ? "going" : "open", who: k?.by ?? null, helpers: [], help: false, to: null, seen: [], call: k ? [] : [me()], calls: Math.floor((now() - o.alarm.t) / 60), again: false, waited: null, done: null } as never }; }));
  if (s) alertRing(feelFor(s, { quiet: false, silent: false, lowData: false }).tones, EMULATOR_REGISTER.sounds.volume_gain[KIT.now().volume] ?? 0.06);
}
const btn = (a: string, word: string, main = false): string => `<button class="${main ? "primary" : "secondary"}" data-act="${a}">${esc(t(word))}</button>`;
const error = (field: string): string => (F.msg && F.field === field ? noticeHtml(t, { level: "error", text: F.msg, field, how: F.how }) : "");
const facts = (...l: string[]): string => l.filter(Boolean).map((x) => `<bdi>${esc(x)}</bdi>`).join(" · ");
const alarmText = (k: MdClient, a: CaAlarm): string => `${k.name}, ${place(k, a)}: ${cvAlarm(L, a.kind)}`;
function nowView(): string {
  const all = M.open();
  return `<h2>${esc(t("ga_r_now"))}</h2>${all.length ? `<div class="al-list" data-order="fixed" data-why="safety">${all.map(({ client, alarm, over }) => { const k = M.case_(client.id, alarm.id), min = Math.floor((now() - alarm.t) / 60);
    return alertNoteHtml(t, { word: over ? "overdue" : cnWord(alarm), text: alarmText(client, alarm), how: k ? t("cv_m_has", { name: PEOPLE_[k.by] ?? "" }) : t("al_waiting", { n: num(min) }), acts: !k ? [{ label: t("cv_m_take"), act: `take:${client.id}:${alarm.id}`, main: true }] : k.by === me() ? [{ label: t("cv_m_open"), act: `case:${k.id}`, main: true }] : M.people.find((p) => p.id === me())?.role === "lead" ? [{ label: t("cv_m_mine"), act: `mine:${k.id}` }] : [] }); }).join("")}</div>` : `<p class="sub">${esc(t("ga_r_calm"))}</p>`}<p class="sub">${esc(t("cv_m_police"))}</p>`;
}
/** One case: look first, then the owner's people in the owner's order, then what it was. */
function caseView(): string {
  const c = M.cases.find((x) => x.id === S.camera)!, k = M.client(c.client)!, a = k.watch.a.alarms.find((x) => x.id === c.alarm)!, cam = k.watch.a.c.camera(a.camera!)!, got = c.calls.some((x) => x.got), next = got ? null : M.next(c.id);
  const see = c.looked === null ? `<div class="acts">${btn("look", "cv_m_look", true)}</div>` : `<figure class="cv-big">${camPictureHtml(L, { id: cam.id, name: t(cam.name), scene: works(k).scene[cam.id] ?? "hall", state: cam.at.state, since: a.t, at: a.t, live: false, masks: cam.masks, seen: [{ kind: "person", at: [5200, 8900] }], stamp: `${PEOPLE_[me()] ?? ""} · ${clock(now())}` })}</figure><p class="sub">${esc(t("cv_m_looked", { time: clock(c.looked) }))}</p>`;
  return `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button><h2>${esc(k.name)}</h2>${alertNoteHtml(t, { word: cnWord(a), text: `${place(k, a)}: ${cvAlarm(L, a.kind)}`, ...(a.why ? { how: t("cv_why", { what: cvWhat(L, a.why.kind), n: num(a.why.sure) }) } : {}) })}${error("look")}${see}
    <section class="card" aria-labelledby="m_c"><h3 id="m_c">${esc(t("cv_m_people"))}</h3>${c.calls.map((x) => `<p>${facts(x.who, t(x.got ? "cv_m_got" : "cv_m_nogot"), clock(x.t))}</p>`).join("")}${next ? `<p><strong>${esc(t("cv_m_call", { name: next }))}</strong></p><div class="acts">${btn("called:yes", "cv_m_got")}${btn("called:no", "cv_m_nogot")}</div>` : got ? "" : `<p class="sub">${esc(t("cv_m_all"))}</p>`}
      ${k.guard ? (c.sent ? `<p role="status">${esc(t("cv_m_sent", { time: clock(c.sent) }))}</p>` : `<div class="acts">${btn("send", "cv_m_send")}</div>`) : ""}</section>
    <section class="card" aria-labelledby="mNote"><h3>${esc(t("cv_what"))}</h3><div class="acts" role="group" data-order="fixed" data-why="most_used">${([["real", "cv_was_real"], ["false", "cv_was_false"], ["test", "cv_was_test"]] as const).map(([v, w]) => `<button class="secondary" aria-pressed="${F.outcome === v}" data-act="was:${v}">${esc(t(w))}</button>`).join("")}</div>${error("mNote")}<label class="field" for="mNote"><span>${esc(t("al_done_what"))}</span><input id="mNote" data-field="note" value="${esc(F.note)}" placeholder="${esc(t("al_done_hint"))}" autocomplete="off"></label><div class="acts">${btn("finish", "cv_m_close", true)}</div></section>`;
}
function clientsView(): string {
  const from = now() - 30 * 24 * H;
  return `<h2>${esc(t("cv_m_clients"))}</h2>${M.clients.map((k) => { const o = k.watch.outside.find((x) => x.who === M.company)!, x = M.report(k.id, from, now() + 1);
    return `<section class="card" aria-labelledby="k_${k.id}"><h3 id="k_${k.id}">${esc(k.name)}</h3><p>${facts(...o.cameras.map((c) => t(k.watch.a.c.camera(c)!.name)))}</p><p class="sub">${esc(t("cv_until", { date: C.date(o.until * 1000) }))}</p><p>${esc(x.alarms ? t("cv_m_month", { n: num(x.alarms), s: num(x.wait_s ?? 0), f: num(x.nothing) }) : t("ga_none"))}</p><p class="sub">${esc(t(k.guard ? "cv_m_guard_yes" : "cv_m_guard_no"))}</p></section>`; }).join("")}`;
}
const tell = (field: string, word: string, how: string): void => { F.field = field; F.msg = t(word); F.how = t(how); };
function work(k: string, v: string, x: string): void {
  F.done = ""; F.msg = ""; const c: MdCase | undefined = M.cases.find((q) => q.id === S.camera);
  if (k === "take") { const r = M.take(v, x, me()); if (r.ok) { clear(); S.view = "case"; S.camera = r.id!; } }
  else if (k === "case") { clear(); S.view = "case"; S.camera = v; }
  else if (k === "mine") { if (M.pass(v, me(), me()).ok) { clear(); S.view = "case"; S.camera = v; } }
  else if (!c) return;
  else if (k === "look") M.look(c.id, me());
  else if (k === "called") { if (!M.called(c.id, v === "yes", me()).ok) tell("look", "cv_m_first", "cv_m_first_how"); }
  else if (k === "send") { if (!M.send(c.id, me()).ok) tell("look", "cv_m_first", "cv_m_first_how"); }
  else if (k === "was") F.outcome = v;
  else if (k === "finish") {
    if (!F.outcome) { tell("mNote", "cv_m_choose", "cv_m_choose_how"); return; }
    const r = M.finish(c.id, F.outcome as "real", F.note, me());
    if (r.ok) { clear(); S.view = "now"; S.camera = ""; F.done = t("cv_m_closed"); } else if (r.why === "look_first") tell("look", "cv_m_first", "cv_m_first_how"); else if (r.why === "tell_somebody") tell("mNote", "cv_m_tell", "cv_m_tell_how"); else tell("mNote", "al_need_note", "ga_need_how");
  }
}
// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [...MON_VIEWS.map((v): Entry => ({ id: v, kind: "action", title: t(MON_WORD[v]), act: `view:${v}` }))],
  account: () => sampleAccount(t, GATE.role() || "guard", ["guard", "manager"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const tabsHtml = (): string => `<div class="tabs" role="tablist" data-order="fixed" data-why="most_used">${MON_VIEWS.map((v) => `<button type="button" role="tab" aria-selected="${S.view === v || (v === "now" && S.view === "case")}" data-act="view:${v}">${esc(t(MON_WORD[v]))}</button>`).join("")}</div>`;
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "cctv.monitoring_desk", "Monitoring desk", { short_side: 768, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** The monitoring desk is a computer or a tablet on a stand, with a touch screen or with keys and no touch (catalog/devices.v1.json: the tablet); the panel chooses. */
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
let SHOWN = "";
function draw(): void { SHOWN = live(); drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): each tab and one camera; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH, step: S.view === "now" ? undefined : S.view } : null),
    state: S, keys: ["view", "camera"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function back(): void { if (TRAIL?.canBack()) { clear(); TRAIL.back(); } else { clear(); S.view = "now"; S.camera = ""; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-cctv")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${body()}</div>${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function body(): string {
  if (GATE.limited) return `${tabsHtml()}<p class="sub">${esc(t("ga_none"))}</p>`;            // the quiet view under duress: no cameras and no alerts
  const done = F.done ? noticeHtml(t, { level: "success", text: F.done }) : "";
  const mine = M.cases.some((c) => c.id === S.camera && !c.done && c.by === me());   // Back to a case that is over, or somebody else's now: the list
  return S.view === "case" && mine ? caseView() : `${tabsHtml()}${done}${S.view === "clients" ? clientsView() : nowView()}`;
}
function act(a: string): void {
  const [k = "", v = "", x = ""] = a.split(":");
  if (GATE.act(a)) { if (!GATE.open) { clear(); F.done = ""; S.view = "now"; S.camera = ""; } return; }
  if (k === "back") { back(); return; }
  if (GATE.limited) { if (k === "view" && (MON_VIEWS as readonly string[]).includes(v)) S.view = v; draw(); return; }
  if (k === "view") { clear(); F.done = ""; S.view = v; S.camera = ""; } else work(k, v, x); draw();
}
function alive(): boolean { ring(); return live() !== SHOWN; }
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "alarms", "clients", "taken", "look_first", "looked", "called", "guard_sent", "tell_first", "note_missing", "closed", "month", "too_long", "somebody_has_it", "calm"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); clear(); draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); S.view = "now"; S.camera = ""; const al = MARKET.alarms.alarms.find((a) => a.kind === "panic")!, steps = ["taken", "look_first", "looked", "called", "guard_sent", "tell_first", "note_missing", "closed", "month"];
      if (k === "clients") act("view:clients"); if (k === "too_long") al.t -= 200; if (k === "somebody_has_it") M.take("k2", al.id, me() === "g2" ? "g1" : "g2");
      if (steps.includes(k)) { act(`take:k2:${al.id}`); if (k === "look_first") act("called:yes"); if (!["taken", "look_first"].includes(k)) act("look"); if (["called", "note_missing", "closed", "month"].includes(k)) { act("called:no"); act("called:yes"); } if (k === "guard_sent") act("send"); }
      if (k === "tell_first" || k === "note_missing" || k === "closed" || k === "month") { act("was:real"); if (k !== "note_missing") F.note = t("al_done_hint"); act("finish"); } if (k === "month") act("view:clients");
      if (k === "calm") for (const o of M.open()) { const c = M.take(o.client.id, o.alarm.id, me()).id!; M.look(c, me()); M.finish(c, "false", "ok", me()); }
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const f = el.dataset["field"] ?? "", v = plain(el.value).slice(0, 300);
if (f === "note") F.note = v; });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); const l = alive(); if (GATE.tick() || (l && GATE.open && !(document.activeElement instanceof HTMLInputElement && $("#screen").contains(document.activeElement)))) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
