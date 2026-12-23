/** LynkSentry control room (build section 7B; LOCATION UPDATE, master blueprint section 91, emulator sentry.control_room). Staff
 *  sign in with their own PIN and see every open incident, the most urgent first, with who has it. In an incident they say
 *  "I have it", write notes, hand it over to a named person with a note, and close it with an outcome and a note; a call for
 *  help is closed before the person says they are safe only by the owner or a manager. The record shows each step and how long
 *  it took. The screens run on the real engine (ts/src/sentrylive.ts LiveSentry). An alarm is never an accusation and LynkOmni
 *  never contacts the police by itself. No position is shown or sent. Sample data only. */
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
import { LiveSentry } from "../../../ts/src/sentrylive.js";
import type { SnIncident, SnKind, SnOutcome, SnStep } from "../../../ts/src/sentrylive.js";
import type { GdAlarmName } from "../../../ts/src/guardlive.js";
import { GUARDING } from "../../../ts/src/guarding.generated.js";


declare const DATA: Build & { brand: { body: string } };
type View = "board" | "incident";
const S: PanelState & { view: View; open: string; typed: string; msg: string; how: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "board", open: "", typed: "", msg: "", how: "", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so every "I have it", note, hand-over and
 *  closing is tied to a person. 8642 is the manager's sample duress PIN: the screen looks the same but shows no incidents, while
 *  the alert leaves silently. Samples only: a real device keeps a slow salted hash in its encrypted database. */
const STAFF = new StaffLock([
  { person: "m1", name: "Eric", role: "manager", pin: "2580", duress: "8642" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "sentry-control-room", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engine, with sample data
const PEOPLE = [{ id: "o1", role: "owner" }, { id: "m1", role: "manager" }, { id: "d1", role: "driver" }];
const NAME: Record<string, string> = { o1: "Grace", m1: "Eric", d1: "Jean" };
const THING: Record<string, string> = { u1: "Motorbike 3", u2: "Van 7", u3: "Trailer 2", u4: "Van 4", d1: "Jean" };   // sample names the business gave its own things
const now = (): number => Math.floor(Date.now() / 1000);
const me = (): string => (GATE.role() === "owner" ? "o1" : "m1");
let X = new LiveSentry(PEOPLE, now);
function seed(): void {
  X = new LiveSentry(PEOPLE, now); X.chain = ["m1", "o1"];
  const t0 = now(), lv = (a: GdAlarmName) => GUARDING.alarms[a].level;
  const up = (id: string, about: string, alarm: GdAlarmName, ago: number): string => X.raise({ id, about, alarm, level: lv(alarm), t: t0 - ago }).id ?? "";
  up("a1", "u1", "moved_without_owner", 300); up("a2", "u1", "tamper", 200);     // one incident with two alarms, nobody has it yet
  const van = up("a3", "u2", "zone_breach", 500); X.hasIt(van, "m1");            // a warning Eric already has
  up("a4", "d1", "sos", 60);                                                     // a call for help: everyone is told at once
  up("a5", "u3", "shock", 900);                                                  // a notice: kept, wakes nobody
  const old = up("a6", "u4", "door_opened", 4000); X.hasIt(old, "o1"); X.close(old, "o1", "false_alarm", t("scr_note_hint"));
}
const inc = (): SnIncident | undefined => X.incident(S.open);
const kindWord = (k: SnKind): string => t(k === "theft" ? "scr_k_theft" : k === "tamper" ? "scr_k_tamper" : k === "crash" ? "scr_k_crash" : k === "sos" ? "scr_k_sos" : k === "custody" ? "scr_k_custody" : "scr_k_other");
const alarmWord = (a: string): string => t(a === "moved_without_owner" ? "scr_a_moved_without_owner" : a === "towed" ? "scr_a_towed" : a === "after_hours" ? "scr_a_after_hours" : a === "zone_breach" ? "scr_a_zone_breach" : a === "tamper" ? "scr_a_tamper" : a === "jamming" ? "scr_a_jamming" : a === "power_cut" ? "scr_a_power_cut" : a === "seal_broken" ? "scr_a_seal_broken" : a === "door_opened" ? "scr_a_door_opened" : a === "shock" ? "scr_a_shock" : a === "gone_silent" ? "scr_a_gone_silent" : a === "crash" ? "scr_a_crash" : "scr_a_sos");
const outcomeWord = (o: SnOutcome): string => t(o === "found" ? "scr_o_found" : o === "resolved" ? "scr_o_resolved" : o === "false_alarm" ? "scr_o_false_alarm" : "scr_o_handed_to_police");
const level = (l: string): string => `<span class="lvl ${l === "urgent" ? "urgent" : "warning"}">${esc(t(l === "urgent" ? "ntf_prio_critical" : "fd_warning"))}</span>`;
const stepWord = (s: SnStep): string => (s.what === "alarm" ? alarmWord(s.text) : s.what === "told" ? t("scr_s_told", { name: NAME[s.text] ?? "" }) : s.what === "has_it" ? t("scr_s_has_it", { name: NAME[s.by] ?? "" }) : s.what === "handed" ? `${t("scr_s_handed")} · ${NAME[s.text.split(":")[0] ?? ""] ?? ""}${s.text.includes(": ") ? ` · ${s.text.slice(s.text.indexOf(": ") + 2)}` : ""}` : s.what === "safe" ? t("scr_safe") : s.what === "closed" ? `${t("ppl_sv_state_closed")} · ${s.text}` : s.text);
const PATH: Record<View, string> = { board: "/protection/incidents", incident: "/protection/incidents" };
const shown = (): SnIncident[] => (GATE.limited ? [] : X.incidents);

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH[S.view] }),
  entries: (): Entry[] => [{ id: "board", kind: "action", title: t("scr_board"), act: "view:board" },
    ...shown().map((i): Entry => ({ id: i.id, kind: "order", title: THING[i.about] ?? "", subtitle: kindWord(i.kind), act: `open:${i.id}` }))],
  account: () => sampleAccount(t, GATE.role() || "manager", ["manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
const whoHas = (i: SnIncident): string => (i.has ? t("scr_has", { name: NAME[i.has] ?? "" }) : t("scr_nobody"));
const row = (i: SnIncident): string => `<li><button class="jb" data-act="open:${i.id}"><strong>${esc(THING[i.about] ?? "")}</strong><span>${esc(kindWord(i.kind))}</span>${i.closed ? `<span>${esc(outcomeWord(i.closed.outcome))}</span>` : `${level(i.level)}<span>${esc(whoHas(i))}</span>`}</button></li>`;
function board(): string {
  const waiting = !S.online && LOG.pending().count ? designedState("sync_pending", t, DATA.statePictures, S.dark, null) : "";
  const all = shown(), open = all.filter((i) => !i.closed).sort((a, b) => (a.level === b.level ? a.opened - b.opened : a.level === "urgent" ? -1 : 1)), closed = all.filter((i) => i.closed);
  const col = (id: string, title: string, list: string[]): string => `<section class="col" aria-labelledby="c_${id}"><h3 id="c_${id}">${esc(title)} <span>${list.length}</span></h3>${list.length ? `<ul data-order="fixed" data-why="time_size">${list.join("")}</ul>` : `<p class="sub">${esc(t("ntf_empty_filter"))}</p>`}</section>`;
  const notices = GATE.limited ? [] : X.notices.map((n) => `<li class="row"><div><strong>${esc(THING[n.about] ?? "")}</strong><span class="sub">${esc(alarmWord(n.alarm))} · ${esc(C.clock(n.t * 1000))}</span></div></li>`);
  return `${waiting}<h2>${esc(t("scr_board"))}</h2><p class="sub">${esc(t("scr_rule"))}</p>
    <div class="cols">${col("o", t("ppl_sv_state_open"), open.map(row))}${col("c", t("ppl_sv_state_closed"), closed.map(row))}${col("n", t("scr_notices"), notices)}</div>`;
}
function detail(i: SnIncident): string {
  const rv = X.review(i.id), mine = i.has === me(), others = PEOPLE.filter((p) => p.id !== me() && (GUARDING.incidents.manage as readonly string[]).includes(p.role));
  const acts = i.closed ? "" : `${i.has ? "" : `<div class="acts"><button class="primary" data-act="has">${esc(t("scr_i_have"))}</button></div>`}
    <label class="field" for="incNote"><span>${esc(t("scr_note"))}</span><input id="incNote" data-field="note" value="${esc(S.typed)}" placeholder="${esc(t("scr_note_hint"))}" autocomplete="off"></label>
    <div class="acts"><button class="secondary" data-act="note" data-saves>${esc(t("scr_add_note"))}</button>${mine ? others.map((p) => `<button class="secondary" data-act="hand:${p.id}" data-saves>${esc(t("scr_hand_to", { name: NAME[p.id] ?? "" }))}</button>`).join("") : ""}</div>
    <section class="card" aria-labelledby="c_close"><h3 id="c_close">${esc(t("scr_close"))}</h3><div class="acts" role="group" aria-labelledby="c_close">${GUARDING.incidents.outcomes.map((o) => `<button class="secondary" data-act="close:${o}" data-saves>${esc(outcomeWord(o))}</button>`).join("")}</div></section>`;
  const review = rv ? [rv.told_s !== null ? t("scr_rv_told", { n: rv.told_s }) : "", rv.had_s !== null ? t("scr_rv_had", { n: rv.had_s }) : "", rv.closed_s !== null ? t("scr_rv_closed", { n: rv.closed_s }) : ""].filter(Boolean).map((x) => `<p class="sub">${esc(x)}</p>`).join("") : "";
  const log = `<section class="card" aria-labelledby="c_log"><h3 id="c_log">${esc(t("ppl_qu_history"))}</h3>${review}${[...i.steps].reverse().map((s) => `<div class="row"><div><strong>${esc(stepWord(s))}</strong><span class="sub">${esc(C.clock(s.t * 1000))}${NAME[s.by] && s.what !== "has_it" ? ` · ${esc(NAME[s.by] ?? "")}` : ""}</span></div></div>`).join("")}</section>`;
  return `${backLink()}<h2>${esc(THING[i.about] ?? "")}</h2><p>${esc(kindWord(i.kind))}</p><p>${i.closed ? `<span class="tag">${esc(outcomeWord(i.closed.outcome))}</span>` : `${level(i.level)} <span class="tag">${esc(whoHas(i))}</span>`}</p>
    ${i.kind === "sos" && i.person_safe ? noticeHtml(t, { level: "success", text: t("scr_safe") }) : ""}${S.msg ? noticeHtml(t, { level: "error", text: S.msg, field: "incNote", how: S.how }) : ""}${acts}${log}`;
}

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "sentry.control_room", "Control room", { short_side: 768, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** The control room screen is a tablet with a touch screen, or with keys and no touch (catalog/devices.v1.json: the tablet); the panel chooses. */
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the board and an open incident; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH[S.view], step: S.view === "incident" ? "incident" : undefined } : null),
    state: S, keys: ["view", "open"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function back(): void { S.msg = ""; S.how = ""; S.typed = ""; if (TRAIL?.canBack()) TRAIL.back(); else { S.view = "board"; S.open = ""; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-sentry")}</span><strong>${esc(t("scr_board"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures); const i = inc();
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${S.view === "incident" && i ? detail(i) : board()}</div>${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function act(a: string): void {
  if (GATE.act(a)) return;
  const [k = "", v = ""] = a.split(":"); const i = inc();
  if (k === "view") { S.view = "board"; S.open = ""; S.msg = ""; S.typed = ""; }
  else if (k === "open") { const ok = shown().some((y) => y.id === v); S.open = ok ? v : ""; S.view = ok ? "incident" : "board"; S.typed = ""; S.msg = ""; }
  else if (k === "back") { back(); return; }
  else if (i && !GATE.limited && (k === "has" || k === "note" || k === "hand" || k === "close")) {
    const o = GUARDING.incidents.outcomes.find((y) => y === v);
    const r = k === "has" ? X.hasIt(i.id, me()) : k === "note" ? X.note(i.id, me(), S.typed) : k === "hand" ? X.handOver(i.id, me(), v, S.typed) : o ? X.close(i.id, me(), o, S.typed) : { ok: false };
    S.msg = ""; S.how = "";
    if (r.ok) { if (k !== "has") S.typed = ""; }
    else if (r.why === "note_missing" || r.why === "reason_missing") { S.msg = t("scr_need_text"); S.how = t("scr_need_how"); }
    else if (r.why === "person_not_safe") { S.msg = t("scr_not_safe"); S.how = t("fd_ask_manager"); }
  }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "board", "urgent", "has_it", "sos", "sos_safe", "no_note", "closed"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); S.view = "board"; S.open = ""; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); S.msg = ""; S.how = ""; S.typed = ""; S.open = ""; S.view = k === "board" ? "board" : "incident";
      const [theft, van, sos, old] = X.incidents.map((x) => x.id);
      if (k === "urgent" || k === "no_note") S.open = theft!;
      if (k === "has_it") S.open = van!;
      if (k === "sos" || k === "sos_safe") S.open = sos!;
      if (k === "sos_safe") X.safe(sos!, "d1");
      if (k === "no_note") { S.msg = t("scr_need_text"); S.how = t("scr_need_how"); }
      if (k === "closed") S.open = old!;
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; if (el.dataset["field"] === "note") S.typed = plain(el.value).slice(0, 200); });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); const typing = document.activeElement?.getAttribute("data-field") === "note"; if (GATE.tick() || (!typing && X.tick() > 0)) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
