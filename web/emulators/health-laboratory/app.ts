/** The laboratory's own tablet (MED, build section 9C; catalog/health.v1.json "laboratory"). A nurse takes the sample and the tube gets its
 *  number; the laboratory knows a tube only by that number, measures its control first, types a value or takes it from the machine, looks
 *  again at one that is dangerous or very different, and releases it. A dangerous result calls the clinicians until one says what was done. A
 *  message that fits no tube waits for a person. Everything runs on the real engine (ts/src/medcare.ts and medlab.ts) with no internet.
 *  Sample people, ranges and limits only, never medical advice. The product's name and mark wait for the lawyer (ledger item
 *  medix_name_clearance), so neither is shown here. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, plain, stateButtons, pageWaiting } from "../../../ts/src/emulator.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { alertNoteHtml, alertTagHtml, AlertBell, alertRing } from "../../../ts/src/alertcard.js";
import { medAlertAct, medAlertCards, medAlertsHtml } from "../../../ts/src/medalert.js";
import type { MedAlertBox, MedAlertHost } from "../../../ts/src/medalert.js";
import { loadPrefs } from "../../../ts/src/soundprefs.js";
import { feelFor } from "../../../ts/src/notify.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { LiveMed } from "../../../ts/src/medcare.js";
import type { MedOp, MedRole } from "../../../ts/src/medcare.js";
import { HwSim, hardwareLineHtml, hardwarePanelHtml, intakeSheetHtml } from "../../../ts/src/hardware.js";
import { medEvent } from "../../../ts/src/medreach.js";


import { LiveLab, medKeepOrder, medValueRead } from "../../../ts/src/medlab.js";
import type { MedLabLine } from "../../../ts/src/medlab.js";
import { MED_SAMPLE_LIMITS, MED_SAMPLE_TESTS, medSampleTest } from "../../../ts/src/medsample.js";

declare const DATA: Build & { brand: { body: string } };
type View = "todo" | "one" | "control" | "machine" | "done";
type Msg = { level: "error" | "warning" | "success" | "info"; text: string; how?: string; field?: string } | null;
const S: PanelState & { view: View; id: string; f: Record<string, string>; open: string; tick: Record<string, boolean>; printed: string; msg: Msg; ticks: number } =
  { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "todo", id: "", f: {}, open: "", tick: {}, printed: "", msg: null, ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });

/** Everyone has their own PIN (owner rule 2026-11-24). 8642 is the laboratory's sample duress PIN: the screen looks the same but shows
 *  nobody, while the alert leaves silently. Samples only: a real device keeps a slow salted hash in its encrypted database. */
const TEAM: { id: string; name: string; role: MedRole; pin: string; duress?: string }[] = [
  { id: "leo", name: "Leo", role: "laboratory", pin: "4719", duress: "8642" }, { id: "mia", name: "Mia", role: "laboratory", pin: "6284" }, { id: "nia", name: "Nia", role: "nurse", pin: "1357" }];
const CARE = [{ id: "ama", name: "Ama", role: "doctor" as MedRole }, { id: "rosa", name: "Rosa", role: "reception" as MedRole }];
const STAFF = new StaffLock(TEAM.map((x) => ({ person: x.id, name: x.name, role: x.role, pin: x.pin, ...(x.duress ? { duress: x.duress } : {}) })));
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "health-laboratory", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });
const me = (): string => GATE.me()?.person ?? "";
const who = (id: string): string => [...TEAM, ...CARE].find((x) => x.id === id)?.name ?? "";
const HW = new HwSim(["scanner", "label_printer"]);

// ---- the real engine, with sample people and the sample ranges of ts/src/medsample.ts
const now = (): number => Math.floor(Date.now() / 60_000);
let M: LiveMed, L: LiveLab, NAMES: Record<string, string> = {}, sent = 0, TRACK: Record<string, string> = {};
function seed(): void {
  let at = now() - 3 * 1440; NAMES = {}; TRACK = {};
  M = new LiveMed("lab", [...TEAM, ...CARE].map((x) => ({ id: x.id, role: x.role })), () => (at || now()), { limits: MED_SAMPLE_LIMITS });
  L = new LiveLab(M, MED_SAMPLE_TESTS, (x) => { LOG.emit("parcel_asked", { ref: x.ref }); return true; });
  const add = (name: string): string => { const r = M.register("rosa", { ref: `vault-${name}` }); if (r.ok) NAMES[r.p] = name; return r.ok ? r.p : ""; };
  const ask = (p: string, x: string, after = 1): string => { at += after; const r = M.order("ama", p, x); return r.ok ? r.id : ""; };
  const take = (o: string, here = true): string => { const r = L.take("nia", o, true); if (r.ok && here) L.arrive("leo", r.no); return r.ok ? r.no : ""; };
  const alma = add("Alma"), jean = add("Jean"), bea = add("Bea"), omar = add("Omar"), lina = add("Lina"), sam = add("Sam");
  L.control("leo", "potassium", 42); const old = ask(alma, "potassium"); take(old); L.enter("leo", old, 41); L.release("leo", old); M.confirm("ama", old);
  at = now() - 95; L.control("mia", "potassium", 42); L.control("mia", "haemoglobin", 140);
  const s = ask(sam, "haemoglobin"); take(s); L.sendAway("leo", s, t("lb_p_lake"));
  at = now() - 70; take(ask(bea, "haemoglobin")); at = now() - 50; take(ask(alma, "potassium")); take(ask(jean, "glucose", 3)); take(ask(omar, "potassium", 3), false); ask(lina, "glucose", 5);
  const d = ask(omar, "haemoglobin", 2); take(d); L.enter("leo", d, 138); L.release("leo", d); M.confirm("nia", d);
  L.machine("LAB-404", "potassium", 47); at = 0; sent = M.log.size;
}
/** What leaves the device: a kind, a time and a tracking number, never who with what (ts/src/medreach.ts medEvent). */
function tell(): void {
  const all = [...M.log.all()].sort((a, b) => Number(a.id.split(":")[1]) - Number(b.id.split(":")[1]));
  for (const o of all.slice(sent)) { const e = medEvent(o as MedOp, (p) => (TRACK[p] ??= `T${Object.keys(TRACK).length + 1}`)); LOG.emit(e.type, { ref: e.ref }); }
  sent = all.length;
}
const role = (): MedRole => M.roleOf(me()) ?? "nurse";
const hidden = (): boolean => GATE.limited;               // the quiet duress view shows nobody
const tabs = (): View[] => (role() === "laboratory" ? ["todo", "control", "machine", "done"] : ["todo"]);
const tabOf = (v: View): View => (v === "one" ? "todo" : v);
const PATH: Record<View, string> = { todo: "/health/tests", one: "/health/tests/sample", control: "/health/tests/quality", machine: "/health/tests/machine", done: "/health/tests/released" };
const tabWord = (v: View): string => t(v === "control" ? "lb_controls" : v === "machine" ? "lb_machine" : v === "done" ? "lb_done" : "lb_todo");
const name = (p: string): string => NAMES[p] ?? NAMES[M.id(p)] ?? "";
const num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n);
const testWord = (x: string): string => t(x === "potassium" ? "lb_t_potassium" : x === "haemoglobin" ? "lb_t_haemoglobin" : "lb_t_glucose");
/** A value with its unit, in the reader's own way of writing numbers. */
const bare = (x: string, v: number): string => { const p = medSampleTest(x).places; return new Intl.NumberFormat(C.locale(), { minimumFractionDigits: p, maximumFractionDigits: p }).format(v / 10 ** p); };
const val = (x: string, v: number): string => medKeepOrder(`${bare(x, v)} ${medSampleTest(x).unit}`, W.dir());

const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: document.querySelector("#screen h2")?.textContent?.trim() || t("lb_title"), path: PATH[S.view] }),
  entries: (): Entry[] => [...tabs().map((v): Entry => ({ id: v, kind: "action", title: tabWord(v), act: `view:${v}` })),
    ...(hidden() ? [] : L.waiting().map((x): Entry => ({ id: x.order.id, kind: "action", title: `${name(x.order.p)} · ${testWord(x.order.test)}`, act: `one:${x.order.id}` })))],
  account: () => sampleAccount(t, "manager", ["manager"], t("lb_place"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

// ---- the screens
const field = (id: string, label: string, hint: string, o: { whole?: boolean; max?: number } = {}): string => `<label class="field" for="f_${id}"><span>${esc(label)}</span><input id="f_${id}" data-field="${id}" value="${esc(S.f[id] ?? "")}" placeholder="${esc(hint)}" aria-label="${esc(label)}" maxlength="${o.max ?? 300}"${o.whole ? ' inputmode="numeric"' : ""} autocomplete="off"></label>`;
const choice = (id: string, label: string, all: readonly string[], word: (x: string) => string): string => `<label class="field" for="f_${id}"><span>${esc(label)}</span><select id="f_${id}" data-field="${id}">${all.map((x) => `<option value="${esc(x)}"${(S.f[id] ?? all[0]) === x ? " selected" : ""}>${esc(word(x))}</option>`).join("")}</select></label>`;
const btn = (a: string, word: string, main = false): string => `<button class="${main ? "primary" : "secondary"}" data-act="${a}" data-saves>${esc(word)}</button>`;
const card = (id: string, title: string, body: string): string => `<section class="card" aria-labelledby="c_${id}"><h3 id="c_${id}">${esc(title)}</h3>${body}</section>`;
const line = (a: string, b: string, more = ""): string => `<li class="row"><div><strong>${esc(a)}</strong>${b ? `<span class="sub">${esc(b)}</span>` : ""}</div>${more}</li>`;
const list = (rows: string[], none: string): string => (rows.length ? `<ul data-order="fixed" data-why="time_size">${rows.join("")}</ul>` : `<p class="sub">${esc(none)}</p>`);
const notice = (): string => (S.msg ? noticeHtml(t, { level: S.msg.level, text: S.msg.text, ...(S.msg.how ? { how: S.msg.how } : {}), ...(S.msg.field ? { field: S.msg.field } : {}) } as Parameters<typeof noticeHtml>[1]) : "");
const tag = (word: string): string => `<span class="tag">${esc(word)}</span>`;
const tickBox = (id: string, label: string): string => `<label class="tick"><input type="checkbox" data-tick="${id}"${S.tick[id] ? " checked" : ""}><span>${esc(label)}</span></label>`;
const stateWord = (x: MedLabLine): string => t(x.state === "to_take" ? "lb_s_to_take" : x.state === "taken" ? "lb_s_taken" : x.state === "here" ? "lb_s_here" : x.state === "to_check" ? "lb_s_check" : x.state === "away" ? "lb_s_away" : "lb_done");
const lateTag = (x: MedLabLine): string => (x.late ? alertTagHtml(t, "overdue") : "");
const whyWord = (w: string): string => t(w === "no_label" ? "lb_w_label" : w === "too_little" ? "lb_w_little" : w === "broken" ? "lb_w_broken" : "lb_w_old");
const WHYS = ["no_label", "too_little", "broken", "too_old"] as const;
const usualLine = (x: string): string => { const u = medSampleTest(x).usual; return t("lb_usual", { low: bare(x, u.low), high: val(x, u.high) }); };
const usualTag = (x: string, v: number): string => { const u = L.usual(x, v); return M.danger(x, v) ? `<span class="tri tri-red">${icon("ui-warning")}${esc(t("lb_danger"))}</span>` : u === "usual" ? "" : `<span class="tri tri-yellow">${esc(t(u === "below" ? "lb_below" : "lb_above"))}</span>`; };
/** A dangerous result calls the clinicians on whatever page they are, until somebody says what was done (LIVE ALERTS). */
let BOX: MedAlertBox | null = null; const BELL = new AlertBell();
const host = (): MedAlertHost => ({ t, me: me(), line: ["ama", "nia"], people: [...TEAM, ...CARE], name: who, num, when: (m) => C.clock(m * 60_000), text: (o) => t("lb_critical", { name: name(o.p), test: testWord(o.test), n: val(o.test, o.result ?? 0) }), typed: S.f.al_text ?? "", box: BOX });
const calls = (): string => (!hidden() ? medAlertsHtml(M, host()) : "");
/** It sounds when it comes and at each call; never in the quiet duress view. A minute that passes is shown at once, but never while somebody types or while help outlines a part. */
let MINUTE = 0;
function ringNow(): void {
  if (!GATE.open || !(!hidden())) return;
  const s = BELL.due(medAlertCards(M, host())); if (s) alertRing(feelFor(s, { quiet: false, silent: false, lowData: false }).tones, EMULATOR_REGISTER.sounds.volume_gain[loadPrefs().volume] ?? 0.06);
  if (now() !== MINUTE && !document.querySelector(".mo-found")) { const f = document.activeElement; MINUTE = now(); if (!(f && $("#screen").contains(f) && /^(INPUT|SELECT|TEXTAREA)$/.test(f.tagName)) && M.dangerous([]).length) draw(); }
}
function todo(): string {
  const lab = role() === "laboratory", all = hidden() ? [] : L.waiting().filter((x) => lab || x.state === "to_take" || x.state === "taken"), tubes = lab ? L.waiting().filter((x) => x.state === "taken" || x.state === "here").map((x) => x.no!).slice(0, 2) : [];
  return `<h2>${esc(t("lb_todo"))} <span class="count">${esc(num(all.length))}</span></h2>${notice()}
    ${lab && !hidden() ? `<div class="card"><div class="inline">${field("no", t("lb_number"), "LAB-12", { max: 20 })}${btn("arrive", t("lb_check"), true)}</div><p class="sub">${esc(t("lb_samples"))}</p><div class="acts" data-order="fixed" data-why="numbered">${[...tubes, "LAB-900"].map((n) => `<button class="secondary" data-act="scan:${esc(n)}">${icon("ui-qr")}${esc(n)}</button>`).join("")}</div></div>` : ""}
    ${all.length ? `<ul class="line" data-order="fixed" data-why="safety">${all.map((x) => `<li><button class="jb" data-act="one:${esc(x.order.id)}"><strong>${esc(`${name(x.order.p)} · ${testWord(x.order.test)}`)}</strong><span>${esc([x.no ?? "", t("lb_minutes", { n: num(x.waited) })].filter(Boolean).join(" · "))}</span><span class="tag">${esc(stateWord(x))}</span>${lateTag(x)}</button></li>`).join("")}</ul>` : `<p class="sub">${esc(t("lb_nobody"))}</p>`}`;
}
/** What is printed for the tube: its number, large, and whose it is, so the name is checked with the person still there. */
const label = (x: MedLabLine): string => `<div class="rxlabel"><strong>${esc(x.no ?? "")}</strong><span>${esc(name(x.order.p))}</span><span>${esc(t("lb_place"))}</span></div>`;
function one(): string {
  const x = hidden() ? undefined : L.one(S.id); if (!x) return todo();
  const o = x.order, test = medSampleTest(o.test), lab = role() === "laboratory", before = L.before(o.id), head = `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button><h2>${esc(`${name(o.p)} · ${testWord(o.test)}`)}</h2>${notice()}
    <p class="acts"><span class="tag">${esc(stateWord(x))}</span>${lateTag(x)}</p><p class="sub">${esc([t("lb_asked_by", { name: who(o.by) }), x.no ?? "", x.place ?? ""].filter(Boolean).join(" · "))}</p>${x.refused ? alertNoteHtml(t, { word: "please_check", text: `${t("lb_cannot")}: ${whyWord(x.refused)}`, how: t("lb_take_new") }) : ""}`;
  if (x.state === "to_take") return `${head}${card("take", t("lb_take"), `${tickBox("asked", t("lb_name_asked"))}<div class="acts">${btn("take", t("lb_take"), true)}</div>`)}`;
  const tube = card("tube", t("lb_number"), `${label(x)}<div class="acts"><button class="secondary" data-act="print">${esc(t("lb_print"))}</button></div>${S.printed === o.id ? `<p class="ok">${icon("ui-check")} ${esc(t("done"))}</p>` : ""}`);
  if (!lab) return `${head}${tube}`;
  const refuse = card("refuse", t("lb_cannot"), `<div class="inline">${choice("rwhy", t("lb_reason"), WHYS, whyWord)}${btn("refuse", t("lb_take_new_btn"))}</div>`);
  if (x.state === "taken") return `${head}${tube}<div class="acts">${btn("here", t("lb_s_here"), true)}</div>${refuse}`;
  const ready = L.ready(o.test), info = `<p class="sub">${esc([usualLine(o.test), before ? t("lb_before", { n: val(o.test, before.value) }) : ""].filter(Boolean).join(" · "))}</p>`;
  const enter = (word: string, main: boolean): string => `<div class="inline">${field("value", `${t("lb_result")} (${test.unit})`, bare(o.test, test.usual.low), { max: 8 })}${btn("enter", word, main)}</div>`;
  if (x.state === "away") return `${head}${tube}${card("back", t("lb_came_back"), `${info}${enter(t("lb_save"), true)}`)}${refuse}`;
  const wait = ready || x.from === "away" ? "" : noticeHtml(t, { level: "error", text: t("lb_control_first"), fix: { label: t("lb_controls"), act: "view:control" } });
  if (x.state === "to_check") { const again = L.lookAgain(o.id); return `${head}${wait}${card("check", t("lb_s_check"), `<p class="big">${esc(val(o.test, x.value!))} ${usualTag(o.test, x.value!)}</p>${info}${again ? `${alertNoteHtml(t, { word: "please_check", text: t("lb_look"), how: t("lb_look_how") })}${tickBox("looked", t("lb_looked"))}` : ""}<div class="acts">${btn("release", t("lb_release"), true)}</div>`)}${card("type", t("lb_correct"), enter(t("lb_save"), false))}${refuse}`; }
  return `${head}${wait || card("type", t("lb_result"), `${info}${enter(t("lb_save"), true)}`)}${card("away", t("lb_other_lab"), `<div class="inline">${field("place", t("lb_which_lab"), t("lb_p_lake"), { max: 80 })}${btn("away", t("lb_send"))}</div>`)}${refuse}${tube}`;
}
function control(): string {
  return `<h2>${esc(t("lb_controls"))}</h2><p class="sub">${esc(t("lb_control_note"))}</p>${notice()}${hidden() ? "" : MED_SAMPLE_TESTS.map((x) => { const c = L.lastControl(x.id), ok = L.ready(x.id); return card(`q${x.id}`, testWord(x.id), `<p>${ok ? `<span class="tri tri-green">${icon("ui-check")}${esc(t("lb_passed"))}</span>` : c && !c.passed ? `<span class="tri tri-orange">${icon("ui-warning")}${esc(t("lb_failed"))}</span>` : `<span class="tri">${esc(t("lb_control_first"))}</span>`} <span class="sub">${c ? esc(`${val(x.id, c.value)} · ${who(c.by)} · ${C.date(c.at * 60_000)}, ${C.clock(c.at * 60_000)}`) : ""}</span></p>
    <div class="inline">${field(`c_${x.id}`, medKeepOrder(`${bare(x.id, x.control.low)} – ${bare(x.id, x.control.high)} ${x.unit}`, W.dir()), bare(x.id, x.control.low), { max: 8 })}${btn(`control:${x.id}`, t("lb_save"), !ok)}</div>`); }).join("")}`;
}
function machine(): string {
  const all = hidden() ? [] : L.strays();
  return `<h2>${esc(t("lb_machine"))} <span class="count">${esc(num(all.length))}</span></h2><p class="sub">${esc(t("lb_stray_note"))}</p>${notice()}${all.map((x) => card(`s${x.id.replace(":", "")}`, `${testWord(x.test)} · ${val(x.test, x.value)}`, `<p class="sub">${esc(`${x.no} · ${C.clock(x.at * 60_000)}`)}</p><div class="inline">${field(`s_${x.id}`, t("lb_number"), "LAB-12", { max: 20 })}${btn(`stray:${x.id}`, t("lb_save"), true)}</div><div class="acts">${btn(`strayno:${x.id}`, t("lb_not_used"))}</div>`)).join("") || `<p class="sub">${esc(t("lb_none"))}</p>`}`;
}
function doneList(): string {
  const all = hidden() ? [] : L.released().slice(0, 20);
  return `<h2>${esc(t("lb_done"))}</h2>${notice()}${all.length ? `<ul data-order="fixed" data-why="time_size">${all.map((x) => { const o = x.order, fx = L.fixed(o.id).at(-1); return `<li class="card"><div class="row"><div><strong>${esc(`${name(o.p)} · ${testWord(o.test)}`)}</strong><span>${esc(val(o.test, o.result ?? 0))} ${usualTag(o.test, o.result ?? 0)}</span>${fx ? `<span class="sub">${esc(`${t("lb_was", { n: val(o.test, fx.was) })} ${fx.why}`)}</span>` : ""}</div>${o.critical && !o.steps.some((x) => x.what === "done") ? alertTagHtml(t, "urgent") : `<span class="tag">${esc(o.confirmed ? t("lb_seen_by", { name: who(o.confirmed.by) }) : t("lb_not_seen"))}</span>`}</div>
    ${S.open === o.id ? `<div class="inline">${field("fixv", `${t("lb_right_value")} (${medSampleTest(o.test).unit})`, bare(o.test, o.result ?? 0), { max: 8 })}${field("fixw", t("lb_reason"), t("lb_fix_hint"), { max: 200 })}${btn(`fix:${o.id}`, t("lb_save"), true)}</div>` : `<div class="acts"><button class="secondary" data-act="openfix:${esc(o.id)}">${esc(t("lb_correct"))}</button></div>`}</li>`; }).join("")}</ul>` : `<p class="sub">${esc(t("lb_none"))}</p>`}`;
}

const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
const WAIT = new PageWait();
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
const fresh = (): void => { S.msg = null; S.f = {}; S.open = ""; S.tick = {}; S.printed = ""; };
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH[S.view], step: S.view === "one" ? "one" : undefined } : null), state: S, keys: ["view", "id"], draw: () => { fresh(); draw(); }, scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function draw(): void {
  const el = $("#screen"); if (!el) return;
  if (GATE.open && (!tabs().includes(tabOf(S.view)) || (hidden() && S.view === "one"))) { S.view = "todo"; S.id = ""; }
  DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><strong>${esc(t("lb_title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { const T = tabs(), body = { todo, one, control, machine, done: doneList }[S.view](), n = hidden() ? 0 : L.strays().length;
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${T.length > 1 ? `<nav class="acts" aria-label="${esc(t("lb_title"))}" data-order="fixed" data-why="most_used">${T.map((v) => `<button class="secondary" data-act="view:${v}" aria-pressed="${tabOf(S.view) === v}">${esc(tabWord(v))}${v === "machine" && n ? ` · ${esc(num(n))}` : ""}</button>`).join("")}</nav>` : ""}${hardwareLineHtml(t, HW)}${intakeSheetHtml(t, HW)}${calls()}${body}<p class="sub">${esc(t("lb_sample"))}</p></div>${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body; const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
  wireNotices(el); if (GATE.open) pageWaiting(WAIT, S, el, t, draw);
  if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen();
}
function back(): void { fresh(); if (TRAIL?.canBack()) TRAIL.back(); else { S.view = "todo"; S.id = ""; draw(); } }
const need = (k: string, text = t("lb_need")): void => { S.msg = { level: "error", text, how: t("lb_need_how"), field: `f_${k}` }; };
const fail = (text: string, how: string): void => { S.msg = { level: "error", text, how }; };
const done = (...k: string[]): void => { for (const x of k) delete S.f[x]; S.msg = { level: "success", text: t("lb_saved") }; };
/** Every refusal of the engine, in words and with what to do next. */
function refused(why: string, box = "value"): void {
  if (why === "no_such_number" || why === "other_test") fail(t("lb_no_number"), t("lb_read_again")); else if (why === "control_first") S.msg = null; else if (why === "ask_the_name") fail(t("lb_tick_first"), t("lb_name_asked")); else if (why === "look_again") fail(t("lb_tick_first"), t("lb_looked"));
  else if (why === "not_possible") need(box, t("lb_not_possible")); else if (why === "number") need(box); else if (why === "reason") need("fixw"); else if (why === "place") need("place"); else fail(t("lb_changed"), t("lb_open_again"));
}
/** A tube is found only by its number, from the scanner or typed; finding it also writes down that it is here. */
function tube(no: string): void { const r = L.arrive(me(), plain(no)); if (!r.ok) { refused(r.why); return; } fresh(); S.view = "one"; S.id = r.order; }
function act(a: string): void {
  if (a.startsWith("emk:")) { const [, k, v] = a.split(":"); if (k === "intake") HW.open(v!, "file"); else if (k === "paper") HW.open(v!, "paper"); else if (k === "fisample") HW.sample(v === "program" ? "program" : "good"); else if (k === "fisend") HW.send(S.online); else if (k === "ficlose") HW.close(); draw(); return; }
  if (GATE.act(a)) { if (!GATE.open) { fresh(); S.id = ""; S.view = "todo"; HW.close(); } draw(); return; }
  if (!GATE.open || (hidden() && !a.startsWith("view:"))) { draw(); return; }
  { const r = medAlertAct(M, me(), a, S.f.al_text ?? ""); if (r) { BOX = r.box; if (!BOX) delete S.f.al_text; if (r.wrote) S.msg = null; tell(); draw(); return; } }
  const i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1), u = me(), f = (x: string): string => (S.f[x] ?? "").trim();
  const go = (r: { ok: boolean; why?: string }, box = "value", ...clear: string[]): boolean => { if (r.ok) done(...clear); else refused(r.why ?? "", box); return r.ok; };
  const read = (box: string, x: string): number | null => { const n = medValueRead(plain(f(box)), medSampleTest(x).places); if (n === null) need(box); return n; };
  const here = L.one(S.id)?.order.test ?? "";
  if (k === "back") { back(); return; }
  if (k === "view") { fresh(); S.view = v as View; S.id = ""; }
  else if (k === "one") { fresh(); S.view = "one"; S.id = v; }
  else if (k === "arrive") { if (!f("no")) need("no"); else tube(f("no")); }
  else if (k === "scan") { if (HW.down("scanner")) S.f.no = v; else tube(v); }
  else if (k === "here") tube(L.one(S.id)?.no ?? "");
  else if (k === "take") go(L.take(u, S.id, S.tick["asked"] === true));
  else if (k === "print") { if (!HW.down("label_printer")) S.printed = S.id; }
  else if (k === "refuse") { if (go(L.refuse(u, S.id, f("rwhy") || WHYS[0]))) S.tick = {}; }
  else if (k === "enter") { const n = read("value", here); if (n !== null) { const x = L.one(S.id)!; S.tick = {}; go(x.state === "away" ? L.back(u, x.no!, n) : L.enter(u, S.id, n), "value", "value"); } }
  else if (k === "release") { if (go(L.release(u, S.id, S.tick["looked"] === true))) { S.view = "done"; S.id = ""; } }
  else if (k === "away") go(L.sendAway(u, S.id, f("place")), "place", "place");
  else if (k === "control") { const n = read(`c_${v}`, v); if (n !== null) { const r = L.control(u, v, n); if (go(r, `c_${v}`, `c_${v}`) && r.ok && !r.passed) fail(t("lb_failed"), t("lb_control_again")); } }
  else if (k === "stray") { if (!f(`s_${v}`)) need(`s_${v}`); else { const r = L.settle(u, v, plain(f(`s_${v}`))); if (!r.ok && r.why === "control_first") fail(t("lb_control_first"), t("lb_controls")); else go(r, `s_${v}`, `s_${v}`); } }
  else if (k === "strayno") go(L.settle(u, v, null));
  else if (k === "openfix") { fresh(); S.open = v; }
  else if (k === "fix") { const n = read("fixv", M.orders().find((o) => o.id === v)?.test ?? ""); if (n !== null && go(L.correct(u, v, n, f("fixw")), "fixv", "fixv", "fixw")) S.open = ""; }
  else if (k === "seen") go(M.confirm(u, v));
  tell(); draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + DEV.control() + hardwarePanelHtml(t, HW);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "todo", "take", "taken", "result", "control_first", "look_again", "away", "control", "machine", "done", "correct", "critical"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); fresh(); S.view = "todo"; S.id = ""; draw(); return; }
    GATE.goAfterPin(() => { seed(); fresh(); S.id = ""; S.view = k === "control" || k === "machine" || k === "done" ? k : "todo";
      const open = (n: string, x: string): string => { const o = L.waiting().find((y) => name(y.order.p) === n && y.order.test === x)?.order.id ?? ""; S.view = "one"; S.id = o; return o; };
      if (k === "take") open("Lina", "glucose"); if (k === "taken") open("Omar", "potassium"); if (k === "result") open("Alma", "potassium"); if (k === "control_first") open("Jean", "glucose"); if (k === "away") open("Sam", "haemoglobin");
      if (k === "look_again" || k === "critical") { const o = open("Alma", "potassium"); L.enter("leo", o, 68); if (k === "critical") { L.release("leo", o, true); S.view = "done"; S.id = ""; } }
      if (k === "correct") { const o = L.released()[0]!.order.id; L.correct("leo", o, 128, t("lb_fix_hint")); S.view = "done"; S.open = o; }
      tell(); draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  const typed = (e: Event): void => { const el = e.target as HTMLInputElement; if (e.type === "input" && DSH.input(el)) return; const q = el.dataset?.["tick"]; if (q) { S.tick[q] = el.checked; return; } const k = el.dataset?.["field"]; if (k) S.f[k] = e.type === "input" && el.tagName === "INPUT" ? el.value.slice(0, 300) : el.value; };
  document.addEventListener("input", typed); document.addEventListener("change", typed);
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (c.dataset["kit"]?.startsWith("hw:")) { HW.set(c.dataset["kit"].slice(3), c.value); draw(); return; } if (DEV.change(c)) { panel(); draw(); return; } if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); const el = document.getElementById("log"); if (el && S.ticks % 3 === 0) el.innerHTML = LOG.html(esc, chip, t("no_events")); if (GATE.tick()) draw(); ringNow(); }, 400);
  new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k), () => DM.touch());
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
watchNames(document.body, () => t);
