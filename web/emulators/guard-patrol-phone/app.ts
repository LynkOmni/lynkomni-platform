/** LynkGuard patrol phone (build section 7B; LOCATION UPDATE, master blueprint section 91, emulator guard.patrol_phone). A guard
 *  signs in with their own PIN, walks the round and scans the code at each point; a code that cannot be read is marked by hand with
 *  a reason. A problem found on the way becomes an alarm, the guard can take an alarm, and can call for help. The round works with
 *  no connection (ts/src/roundlive.ts LiveRounds); alarms and calls for help are the real incidents (ts/src/sentrylive.ts
 *  LiveSentry). A call for help made with no connection says plainly that it is not sent yet. No position is kept: a scan shows
 *  only that the code was read. LynkOmni never contacts the police by itself. Sample data only. */
import { alertNoteHtml, alertTagHtml } from "../../../ts/src/alertcard.js";
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, panelChange, panelHtml, plain, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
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
import { LiveRounds } from "../../../ts/src/roundlive.js";
import type { RdPoint, RdProblem, RdRound } from "../../../ts/src/roundlive.js";
import { LiveSentry } from "../../../ts/src/sentrylive.js";
import type { SnIncident } from "../../../ts/src/sentrylive.js";

declare const DATA: Build;
type View = "home" | "scan" | "hand" | "problem" | "finish";
const S: PanelState & { view: View; point: string; kind: string; typed: string; msg: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "home", point: "", kind: "door_open", typed: "", msg: "", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each guard signs in with their own PIN, so every scan is tied to a person. 8642 is the
 *  sample duress PIN: the phone looks the same but shows no points and no alarms, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "g1", name: "Paul", role: "staff", pin: "1357", duress: "8642" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "guard-patrol-phone", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engines, with sample data
const PEOPLE = STAFF.staff.map((p) => ({ id: p.person, role: p.role }));
const now = (): number => Math.floor(Date.now() / 1000);
const me = (): string => GATE.me()?.person ?? "";
const NAMES = ["pat_p1", "pat_p2", "pat_p3", "pat_p4"], CODES = [1, 2, 3, 4].map((n) => `sample-round-code-${n}`), STRAY = "sample-code-of-another-place";
let R = new LiveRounds(PEOPLE, now), I = new LiveSentry(PEOPLE, now), ROUND = "";
/** What was done with no connection: kept on the phone and sent when it is back, a call for help first. */
let KEPT = new Set<string>(), HELP: "" | "ask" | "waiting" | "sent" = "", FLASH = "", ALARMN = 0;
let WAITING: Parameters<LiveSentry["raise"]>[0][] = [];
function raise(a: Parameters<LiveSentry["raise"]>[0]): void {
  I.raise(a);                                                          // the phone's own record; the office has it once it is sent
  if (!S.online) WAITING.push(a); else said(a);
}
function said(a: Parameters<LiveSentry["raise"]>[0]): void { LOG.emit("ProtectionAlertRaised", { alert_id: a.id, subject_id: a.about, alert: a.alarm, level: a.level }); }
function sendKept(): void {
  if (HELP === "waiting") { HELP = "sent"; raise({ id: `sos-${++ALARMN}`, about: me() || "g1", alarm: "sos", level: "urgent", t: now() }); }
  for (const a of WAITING.splice(0)) said(a);
  KEPT.clear();
}
function seed(): void {
  R = new LiveRounds(PEOPLE, now); I = new LiveSentry(PEOPLE, now); I.chain = ["g1", "m1", "o1"]; R.onAlarm = (a) => raise(a);
  KEPT = new Set(); HELP = ""; FLASH = ""; WAITING = [];
  const plan = R.addPlan({ name: "round", limit_s: 3600, by: "m1", points: CODES.map((code, i) => ({ name: NAMES[i]!, code, walk_s: i === 2 ? 120 : 0 })) }).id!;
  ROUND = R.ask(plan, now() + 300, "m1").id!;
}
const round = (): RdRound => R.round(ROUND)!;
const points = (): RdPoint[] => R.plan(round().plan)!.points;
const name = (p: RdPoint): string => t(p.name === "pat_p1" ? "pat_p1" : p.name === "pat_p2" ? "pat_p2" : p.name === "pat_p3" ? "pat_p3" : "pat_p4");
const clock = (s: number): string => C.clock(s * 1000);
const walking = (): boolean => round().who === me() && round().started !== null && !round().finished;
const alarms = (): SnIncident[] => I.incidents.filter((i) => i.kind !== "sos" && !i.closed);
const helpCall = (): SnIncident | undefined => I.incidents.find((i) => i.kind === "sos" && i.about === me() && !i.closed);
const PATH = "/guard/rounds";

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [{ id: "home", kind: "action", title: t("pat_round"), act: "view:home" }, ...(walking() && !GATE.limited ? [{ id: "scan", kind: "action", title: t("pat_scan"), act: "view:scan" } as Entry, { id: "problem", kind: "action", title: t("pat_problem"), act: "view:problem" } as Entry] : [])],
  account: () => sampleAccount(t, GATE.role() || "staff", ["staff", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
const patHead = (key: string): string => `${backLink()}<h2>${esc(t(key))}</h2>`;
const bad = (field = "patText"): string => (S.msg ? noticeHtml(t, { level: "error", text: S.msg, field, how: t("pat_need_how") }) : "");
const box = (label: string, hint: string): string => `<label class="field" for="patText"><span>${esc(t(label))}</span><input id="patText" data-field="typed" value="${esc(S.typed)}" placeholder="${esc(t(hint))}" autocomplete="off"></label>`;
function helpHtml(): string {
  if (HELP === "ask") return `<div class="sos" role="alertdialog" aria-labelledby="sosQ"><p id="sosQ"><strong>${esc(t("pat_ask"))}</strong></p><button class="primary" data-act="help:yes">${esc(t("pat_help"))}</button><button class="secondary" data-act="help:no">${esc(t("ppl_sv_no"))}</button></div>`;
  if (HELP === "waiting") return `${alertNoteHtml(t, { word: "sos", text: t("pat_wait") })}<div class="stack"><button class="secondary" data-act="help:safe">${esc(t("pat_safe"))}</button></div>`;
  const call = helpCall();
  if (call) return `${alertNoteHtml(t, { word: "sos", text: t("pat_sent") })}${call.person_safe ? `<p>${esc(t("pat_safe_said"))}</p>` : `<div class="stack"><button class="secondary" data-act="help:safe">${esc(t("pat_safe"))}</button></div>`}`;
  return `<div class="stack"><button class="secondary sosbtn" data-act="help:ask">${icon("ui-warning")}${esc(t("pat_help"))}</button></div>`;
}
function alarmsHtml(): string {
  const list = alarms();
  return list.length ? `<section class="mcard" aria-labelledby="c_al"><h3 id="c_al">${esc(t("pat_alarms"))}</h3><ul class="points" data-order="fixed" data-why="time_size">${list.map((i) => { const p = points().find((x) => x.id === i.about);
    return `<li><div>${alertTagHtml(t, i.level === "urgent" ? "urgent" : "please_check")}<strong>${esc(t(i.alarms.some((a) => a.alarm === "seal_broken") ? "pat_k_seal" : "pat_k_door"))}</strong><span class="sub">${p ? `${esc(name(p))} · ` : ""}${esc(clock(i.opened))}</span></div>${i.to === me() ? `<button class="secondary" data-act="accept:${i.id}">${esc(t("al_accept_act"))}</button>` : i.has === me() ? (i.again ? `<button class="secondary" data-act="have:${i.id}">${esc(t("al_still_act"))}</button>` : `<span class="tag">${esc(t("pat_mine"))}</span>`) : i.has ? `<span class="tag">${esc(STAFF.staff.find((x) => x.person === i.has)?.name ?? "")}</span>` : `<button class="secondary" data-act="have:${i.id}">${esc(t("pat_have"))}</button>`}</li>`; }).join("")}</ul></section>` : "";
}
function home(): string {
  if (GATE.limited) return `<h2>${esc(t("pat_round"))}</h2><p class="hint">${esc(t("pat_rule"))}</p>${appShortFooter(C)}`;      // the quiet duress view shows no points and no alarms
  const r = round(), on = walking(), done = r.marks.length, all = points();
  const head = r.finished ? t("pat_done", { time: clock(r.finished.t) }) : r.started !== null ? t("pat_going", { time: clock(r.started) }) : t("pat_due", { time: clock(r.due) });
  const other = r.started !== null && r.who !== me() ? STAFF.staff.find((x) => x.person === r.who)?.name ?? "" : "";
  const list = `<ul class="points" data-order="fixed" data-why="steps">${all.map((p) => { const m = r.marks.find((x) => x.point === p.id);
    return `<li>${icon(m ? "ui-check" : "ui-qr")}<div><strong>${esc(name(p))}</strong><span class="sub">${esc(m ? t("pat_seen", { time: clock(m.t) }) : t("not_yet"))}${m && m.how === "by_hand" ? ` · ${esc(t("ppl_means_hand"))}` : ""}</span></div>${m?.soon ? `<span class="tag">${esc(t("pat_soon"))}</span>` : ""}${m && KEPT.has(p.id) ? chip("queued") : ""}</li>`; }).join("")}</ul>`;
  const acts = r.started === null ? `<div class="stack"><button class="primary" data-act="start">${esc(t("pat_start"))}</button></div>`
    : on ? `<div class="stack"><button class="primary" data-act="view:scan">${icon("ui-qr")}${esc(t("pat_scan"))}</button></div>` : "";
  const more = on ? `<div class="stack"><button class="secondary" data-act="view:problem">${esc(t("pat_problem"))}</button><button class="secondary" data-act="finish">${esc(t("pat_finish"))}</button></div>` : "";
  return `<h2>${esc(t("pat_round"))}</h2><p>${esc(head)}${other ? ` · ${esc(other)}` : ""}</p>${FLASH ? noticeHtml(t, { level: "success", text: FLASH }) : ""}${!S.online && (KEPT.size || WAITING.length) ? noticeHtml(t, { level: "info", text: t("pat_kept") }) : ""}
    ${helpHtml()}${alarmsHtml()}${acts}<p><strong>${esc(t("pat_count", { n: done, m: all.length }))}</strong></p>${list}${more}<p class="hint">${esc(t("pat_rule"))}</p>${appShortFooter(C)}`;
}
/** A real phone reads the code with its camera; here a labelled sample code goes through the same check. */
function scanView(): string {
  return `${patHead("pat_scan")}${S.msg ? noticeHtml(t, { level: "error", text: S.msg, how: t("pat_unknown_how") }) : ""}<section class="mcard" aria-labelledby="c_sm"><h3 id="c_sm">${esc(t("bd_sample"))}</h3><div class="stack">${points().map((p, i) => `<button class="secondary" data-act="read:${i}">${icon("ui-qr")}${esc(name(p))}</button>`).join("")}<button class="secondary" data-act="read:9">${icon("ui-qr")}${esc(t("pat_stray"))}</button></div></section>
    ${R.left(round()).length ? `<div class="stack"><button class="secondary" data-act="view:hand">${esc(t("pat_no_code"))}</button></div>` : ""}`;
}
function handView(): string {
  const left = R.left(round());
  if (!left.some((p) => p.id === S.point)) S.point = left[0]?.id ?? "";
  return `${patHead("pat_no_code")}${bad()}<div class="stack" role="group" aria-label="${esc(t("pat_no_code"))}">${left.map((p) => `<button class="secondary" data-act="point:${p.id}" aria-pressed="${S.point === p.id}">${esc(name(p))}</button>`).join("")}</div>${box("pat_why", "pat_why_hint")}<div class="stack"><button class="primary" data-act="hand" data-saves>${esc(t("pat_mark"))}</button></div>`;
}
const KINDS: { id: RdProblem; word: string }[] = [{ id: "door_open", word: "pat_k_door" }, { id: "light_out", word: "pat_k_light" }, { id: "seal_broken", word: "pat_k_seal" }, { id: "other", word: "pat_k_other" }];
function problemView(): string {
  const all = points();
  if (!all.some((p) => p.id === S.point)) S.point = all[0]!.id;
  return `${patHead("pat_problem")}${bad()}<div class="stack" role="group" aria-label="${esc(t("pat_problem"))}">${KINDS.map((k) => `<button class="secondary" data-act="kind:${k.id}" aria-pressed="${S.kind === k.id}">${esc(t(k.word))}</button>`).join("")}</div>
    <div class="mopts" role="group" aria-label="${esc(t("pat_round"))}">${all.map((p) => `<button data-act="point:${p.id}" aria-pressed="${S.point === p.id}">${esc(name(p))}</button>`).join("")}</div>${box("pat_note", "pat_note_hint")}<div class="stack"><button class="primary" data-act="report" data-saves>${esc(t("ppl_sv_send"))}</button></div>`;
}
function finishView(): string {
  return `${patHead("pat_finish")}${alertNoteHtml(t, { word: "please_check", text: t("pat_missed", { names: R.left(round()).map(name).join(", ") }) })}${bad()}${box("pat_why", "pat_why_hint")}<div class="stack"><button class="primary" data-act="finish" data-saves>${esc(t("pat_finish"))}</button></div>`;
}

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "guard.patrol_phone", "Patrol phone", { short_side: 390, touch: true, camera: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** A guard's phone has a touch screen or a keypad with no touch (catalog/devices.v1.json: the staff phone); the panel chooses. */
const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the round and its steps; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: "home", path: PATH, step: S.view === "home" ? undefined : S.view } : null),
    state: S, keys: ["view"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "phone" });
}
function back(): void { S.msg = ""; S.typed = ""; if (TRAIL?.canBack()) TRAIL.back(); else { S.view = "home"; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  const turned = DM.touch() ? S.turn ?? "upright" : "upright";      // TURN UPDATE 76.8: the phone is tried both ways
  document.querySelector(".phone")?.setAttribute("data-turn", turned);
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: DM.touch() ? "phone.touch" : "phone.keypad", width: 390, height: 844 })));
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-guard")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${body()}</div>${DSH.overlay()}`; }
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function body(): string {
  if (S.view !== "home" && (GATE.limited || !walking())) S.view = "home";       // a finished round, another person or the duress view: only the round itself
  return S.view === "scan" ? scanView() : S.view === "hand" && R.left(round()).length ? handView() : S.view === "problem" ? problemView() : S.view === "finish" ? finishView() : home();
}
const seenNow = (id: string): void => { if (!S.online) KEPT.add(id); };
function go(v: View): void { S.view = v; S.msg = ""; S.typed = ""; }
function act(a: string): void {
  if (GATE.act(a)) return;
  const i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1), who = me();
  if (k === "back") { back(); return; }
  FLASH = "";
  if (GATE.limited) { draw(); return; }
  if (k === "view") go(v === "scan" || v === "hand" || v === "problem" ? v : "home");
  else if (k === "start") R.start(ROUND, who);
  else if (k === "read") {
    const r = R.scan(ROUND, who, CODES[Number(v)] ?? STRAY);
    if (r.ok) { seenNow(r.id!); go("home"); FLASH = `${name(points().find((p) => p.id === r.id)!)}: ${t("pat_seen", { time: clock(round().marks.find((m) => m.point === r.id)!.t) })}`; } else S.msg = t("pat_unknown");
  } else if (k === "point") S.point = v;
  else if (k === "kind") S.kind = v;
  else if (k === "hand") { const r = R.byHand(ROUND, who, S.point, S.typed); if (r.ok) { seenNow(S.point); go("home"); } else S.msg = t("pat_need"); }
  else if (k === "report") { const r = R.problem(ROUND, who, { point: S.point, kind: S.kind as RdProblem, note: S.typed }); if (r.ok) { if (!S.online) KEPT.add("problem"); go("home"); FLASH = S.online ? t("pat_told") : ""; } else S.msg = t("pat_need"); }
  else if (k === "finish") { const r = R.finish(ROUND, who, S.typed); if (r.ok) { if (!S.online) KEPT.add("finish"); go("home"); } else if (S.view !== "finish") go("finish"); else S.msg = t("pat_need"); }
  else if (k === "have") I.hasIt(v, who);
  else if (k === "accept") I.accept(v, who);
  else if (k === "help") {
    if (v === "ask") HELP = "ask";
    else if (v === "no") HELP = "";
    else if (v === "yes") { if (S.online) { HELP = "sent"; raise({ id: `sos-${++ALARMN}`, about: who, alarm: "sos", level: "urgent", t: now() }); } else HELP = "waiting"; }
    else if (v === "safe") { const call = helpCall(); if (call) I.safe(call.id, who); else HELP = ""; }
  }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(DM.touch() ? ["online", "country", "dark", "lang", "turn"] : ["online", "country", "dark", "lang"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "round", "walking", "scan", "wrong_code", "by_hand", "problem", "no_reason", "alarm", "missed", "finished", "help", "help_sent", "help_waiting"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); go("home"); draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); go("home"); const who = me(); if (k !== "round") R.start(ROUND, who);
      if (k === "scan") go("scan");
      if (k === "wrong_code") { go("scan"); act("read:9"); }
      if (k === "by_hand") go("hand");
      if (k === "problem") go("problem");
      if (k === "no_reason") { go("hand"); act("hand"); }
      if (["walking", "alarm", "missed", "finished"].includes(k)) { act("read:0"); act("view:scan"); act("read:1"); act("view:scan"); act("read:2"); FLASH = ""; }
      if (k === "alarm") { S.kind = "door_open"; S.point = points()[1]!.id; act("report"); }
      if (k === "missed") act("finish");
      if (k === "finished") { act("view:scan"); act("read:3"); act("finish"); }
      if (k === "help") act("help:ask");
      if (k === "help_sent") { HELP = "sent"; raise({ id: `sos-${++ALARMN}`, about: who, alarm: "sos", level: "urgent", t: now() }); }
      if (k === "help_waiting") HELP = "waiting";
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; if (el.dataset["field"] === "typed") S.typed = plain(el.value).slice(0, 200); });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (S.online) sendKept(); draw(); if (c.dataset["ctl"] === "turn") (window as unknown as { __refit: () => void }).__refit(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); R.tick(); if (GATE.tick()) draw(); }, 400);
  const base = Number($("#rig").dataset["width"]) || 400;
  (window as unknown as { __refit: () => void }).__refit = () => { const r = $("#rig"); document.documentElement.style.setProperty("--fit", String(Math.min(1, (r.clientWidth - 8) / (S.turn === "sideways" ? 800 : base)))); };
  addEventListener("resize", () => (window as unknown as { __refit: () => void }).__refit());
  (window as unknown as { __refit: () => void }).__refit();
}
void fitToWidth;
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
