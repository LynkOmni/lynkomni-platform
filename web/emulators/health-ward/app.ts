/** The ward's own tablet (MED, build section 9C; catalog/health.v1.json "ward"). A nurse sees every bed, reads the wristband before every
 *  dose, takes the signs that are due and hands the shift over patient by patient; a doctor plans medicines and says who may leave. Danger
 *  calls until somebody goes and says what was done, a controlled medicine needs a second person's own PIN, and nobody leaves with a result left unseen.
 *  Everything runs on the real engine (ts/src/medcare.ts and medward.ts) with no internet. Sample people, medicines and times only, never
 *  medical advice. The product's name and mark wait for the lawyer (ledger item medix_name_clearance), so neither is shown here. */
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
import { AlertBell, alertListHtml, alertNoteHtml, alertRing, alertTagHtml } from "../../../ts/src/alertcard.js";
import type { AlertCard } from "../../../ts/src/alertcard.js";
import { medAlertAct, medMinuteDraw } from "../../../ts/src/medalert.js";
import type { MedAlertBox } from "../../../ts/src/medalert.js";
import { feelFor } from "../../../ts/src/notify.js";
import { loadPrefs } from "../../../ts/src/soundprefs.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { LiveMedTodo, MedSandTasks, MedTodoView } from "../../../ts/src/medtodo.js";
import { LiveMed } from "../../../ts/src/medcare.js";
import type { MedColour, MedList, MedOp, MedRole } from "../../../ts/src/medcare.js";
import { HwSim, hardwareLineHtml, hardwarePanelHtml, intakeSheetHtml } from "../../../ts/src/hardware.js";
import { pinPad } from "../../../ts/src/signin.js";
import { HEALTH_REG } from "../../../ts/src/health.generated.js";
import { medEvent } from "../../../ts/src/medreach.js";
import { LiveWard } from "../../../ts/src/medward.js";
import type { MedDose } from "../../../ts/src/medward.js";

declare const DATA: Build & { brand: { body: string } };
type View = "beds" | "one" | "round" | "dose" | "shift" | "tasks";
type Msg = { level: "error" | "warning" | "success" | "info"; text: string; how?: string; field?: string } | null;
const S: PanelState & { view: View; id: string; due: number; f: Record<string, string>; band: string; signed: string; two: { who: string; pin: string; wrong: boolean } | null; tick: Record<string, boolean>; warn: string[]; printed: string; msg: Msg; ticks: number } =
  { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "beds", id: "", due: 0, f: {}, band: "", signed: "", two: null, tick: {}, warn: [], printed: "", msg: null, ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });

/** Everyone has their own PIN (owner rule 2026-11-24). 8642 is the nurse's sample duress PIN: the screen looks the same but shows nobody,
 *  while the alert leaves silently. Samples only: a real device keeps a slow salted hash in its encrypted database. */
const TEAM: { id: string; name: string; role: MedRole; pin: string; duress?: string }[] = [
  { id: "nia", name: "Nia", role: "nurse", pin: "1357", duress: "8642" }, { id: "noa", name: "Noa", role: "nurse", pin: "2469" }, { id: "ama", name: "Ama", role: "doctor", pin: "2580" }];
const STAFF = new StaffLock(TEAM.map((x) => ({ person: x.id, name: x.name, role: x.role, pin: x.pin, ...(x.duress ? { duress: x.duress } : {}) })));
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "health-ward", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });
const me = (): string => GATE.me()?.person ?? "";
const who = (id: string): string => TEAM.find((x) => x.id === id)?.name ?? "";
const HW = new HwSim(["scanner", "label_printer"]);

// ---- the real engine, with sample people, a sample of the licensed list and sample times
const WHOUR = 60, now = (): number => Math.floor(Date.now() / 60_000);
const midnight = (at: number): number => { const d = new Date(at * 60_000); d.setHours(0, 0, 0, 0); return Math.floor(d.getTime() / 60_000); };
const ITEMS = ["Amoxicillin", "Ibuprofen", "Morphine", "Paracetamol"];
const LIST = (): MedList => ({ day: now() - 3 * 1440, of: { Amoxicillin: ["penicillin"], Ibuprofen: ["anti-inflammatory"], Morphine: ["opioid"], Paracetamol: ["paracetamol"] }, clash: [], two_people: ["Morphine"] });
const BEDS = ["1A", "1B", "2A", "2B", "3A", "3B", "4A", "4B"].map((id) => ({ id, room: id[0]! }));
let M: LiveMed, D: LiveWard, NAMES: Record<string, string> = {}, sent = 0, TRACK: Record<string, string> = {};
/** Sample tasks, as the automations of the cloud would write them. */
let TASKS = new MedSandTasks(() => null);
function taskSeed(): void {
  TASKS = new MedSandTasks((by) => M.roleOf(by)); const s = Math.floor(Date.now() / 1000), pid = (n: string): string => Object.keys(NAMES).find((x) => NAMES[x] === n) ?? "";
  TASKS.add("going_home", "nurse", s - 1800, { p: pid("Bea"), owed_cents: 5_000 }); TASKS.add("give_bed", "nurse", s - 600, { p: pid("Lina") }); TASKS.add("missed_visit", "nurse", s - 86_400, { p: pid("Omar") }); TASKS.add("referral_waits", "doctor", s - 9000, { p: pid("Alma") });
  TODO.use(new LiveMedTodo(TASKS, () => S.online));
}
function seed(): void {
  const end = now(); let at = end - 26 * WHOUR; NAMES = {}; TRACK = {};
  M = new LiveMed("wd", [...TEAM.map((x) => ({ id: x.id, role: x.role })), { id: "rosa", role: "reception" }], () => (at || now()), { list: LIST() });
  D = new LiveWard(M, BEDS, { early: 60, late: 60, midnight });
  const add = (name: string, bed: string, by = "nia"): string => { at += 1; const r = M.register("rosa", { ref: `vault-${name}` }); if (!r.ok) return ""; NAMES[r.p] = name; D.admit(by, r.p, bed); return r.p; };
  const clock = (when: number): number => when - midnight(when), dose = t("wd_dose_hint"), quarter = (x: number): number => x - (x % 15);
  const alma = add("Alma", "1A"), jean = add("Jean", "1B"), omar = add("Omar", "2A"), bea = add("Bea", "2B"), sam = add("Sam", "3A", "noa"), old = add("Lina", "3B");
  M.allergy("nia", alma, "penicillin"); D.flag("nia", omar, "no_food", true); D.flag("nia", bea, "may_fall", true); D.flag("noa", sam, "isolate", true); for (const p of [alma, jean, omar, bea, sam]) D.watch("nia", p, 4 * WHOUR);
  const a = clock(quarter(end - 10)), b = clock(quarter(end - 150));
  D.plan("ama", alma, { item: "Paracetamol", dose, units: 1, times: [a, (a + 480) % 1440, (a + 960) % 1440], days: 5, gap: 240 }); D.plan("ama", jean, { item: "Morphine", dose, units: 1, times: [a, (a + 720) % 1440], days: 2, gap: 300 }); D.plan("ama", bea, { item: "Ibuprofen", dose, units: 1, times: [(a + 240) % 1440, (a + 720) % 1440], days: 3, gap: 240 });
  for (const d of D.doses(at, end - 60)) { at = Math.max(at, d.due); M.give("nia", d.p, d.plan.rx.item, d.due, { second: "noa" }); }
  at = Math.max(at, end - 5 * WHOUR); D.plan("ama", omar, { item: "Amoxicillin", dose, units: 1, times: [b, (b + 480) % 1440, (b + 960) % 1440], days: 5, gap: 240 }); D.mayLeave("ama", old); D.gone("nia", old, "home"); D.care("nia", bea, t("wd_care_hint"), 2 * WHOUR); D.fluid("nia", bea, "in", 250); D.fluid("nia", bea, "in", 200); D.fluid("nia", bea, "out", 300); D.setFood("nia", bea, t("wd_food_hint")); D.close("nia", "4B", t("wd_close_hint"));
  at = end - 3 * WHOUR; for (const [p, pulse] of [[alma, 82], [bea, 76], [sam, 88]] as const) M.signs("nia", p, { pulse, breaths: 16 }, "green"); D.mayLeave("ama", bea); D.leaveStep("nia", bea, "papers"); D.leaveStep("nia", bea, "bill"); D.offer("noa", sam, "nia", t("wd_note_hint"));
  at = end - 6; M.signs("nia", jean, { pulse: 132, breaths: 28 }, "red"); at = 0; sent = M.log.size; taskSeed();
}
/** What leaves the device: a kind, a time and a tracking number, never who with what (ts/src/medreach.ts medEvent). */
function tell(): void {
  const all = [...M.log.all()].sort((a, b) => Number(a.id.split(":")[1]) - Number(b.id.split(":")[1]));
  for (const o of all.slice(sent)) { const e = medEvent(o as MedOp, (p) => (TRACK[p] ??= `T${Object.keys(TRACK).length + 1}`)); LOG.emit(e.type, { ref: e.ref }); }
  sent = all.length;
}
const role = (): MedRole => M.roleOf(me()) ?? "nurse";
const hidden = (): boolean => GATE.limited;               // the quiet duress view shows nobody
const tabs = (): View[] => (role() === "nurse" ? ["beds", "round", "tasks", "shift"] : ["beds", "tasks"]);
const HOME: Partial<Record<View, View>> = { one: "beds", dose: "round" };
const tabOf = (v: View): View => HOME[v] ?? v;
const PATH: Record<View, string> = { beds: "/health/ward", one: "/health/ward/patient", round: "/health/ward/round", dose: "/health/ward/dose", shift: "/health/ward/shift", tasks: "/health/for-you" };
const tabWord = (v: View): string => v === "tasks" ? TODO.tab() : t(v === "round" ? "wd_round" : v === "shift" ? "wd_shift" : "wd_beds");
const name = (p: string): string => NAMES[p] ?? NAMES[M.id(p)] ?? "";
const num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n);
const time = (at: number): string => `\u2068${C.clock(at * 60_000)}\u2069`;   // a time keeps its own order beside a name
const colourWord = (c: MedColour): string => t(c === "red" ? "wd_c_red" : c === "orange" ? "wd_c_orange" : c === "yellow" ? "wd_c_yellow" : "wd_c_green");
const colourTag = (c: MedColour): string => `<span class="tri tri-${c}">${esc(colourWord(c))}</span>`;
const flagWord = (f: string): string => t(f === "no_food" ? "wd_f_food" : f === "isolate" ? "wd_f_isolate" : "wd_f_fall");
const missedWord = (w: string): string => t(w === "refused" ? "wd_m_refused" : w === "asleep" ? "wd_m_asleep" : w === "not_here" ? "wd_m_away" : "wd_m_stock");
const stepWord = (x: string): string => t(x === "medicines" ? "wd_l_medicines" : x === "papers" ? "wd_l_papers" : x === "follow_up" ? "wd_l_follow" : "wd_l_bill");
const FLAGS = ["no_food", "isolate", "may_fall"] as const, MISSED = ["refused", "asleep", "not_here", "no_stock"] as const;

/** What waits for whoever is signed in: the same list on every health screen (ts/src/medtodo.ts). */
const TODO = new MedTodoView({ t, esc, me, open: () => GATE.open, hidden, online: () => S.online, screen: () => $("#screen"), draw: () => draw(), who, name, num, date: (s) => C.date(s * 1000), money: (c) => C.money(c), f: () => S.f }, new LiveMedTodo(TASKS, () => S.online));

const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: document.querySelector("#screen h2")?.textContent?.trim() || t("wd_title"), path: PATH[S.view] }),
  entries: (): Entry[] => [...tabs().map((v): Entry => ({ id: v, kind: "action", title: tabWord(v), act: `view:${v}` })),
    ...(hidden() ? [] : D.beds().filter((b) => b.p).map((b): Entry => ({ id: b.p!, kind: "customer", title: `${b.bed} · ${name(b.p!)}`, act: `one:${b.p}` })))],
  account: () => sampleAccount(t, "manager", ["manager"], t("wd_place"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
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
const warnWords = (w: string[]): string => w.map((x) => (x.startsWith("allergy:") ? `${t("wd_allergic", { list: x.slice(8) })}.` : x.startsWith("clash:") ? t("wd_w_clash", { what: x.slice(6) }) : t("wd_w_list"))).join(" ");
const allergies = (p: string): string => { const a = M.allergies(p); return a.length ? alertNoteHtml(t, { word: "allergy", text: a.join(", "), how: t("wd_allergic_how") }) : `<p class="sub">${esc(t("wd_no_allergy"))}</p>`; };
const others = (): string[] => TEAM.filter((x) => x.id !== me() && M.can(x.id, "give")).map((x) => x.id);
/** The second person of a controlled medicine: chosen by name, then their own PIN on the shared pad. */
function second(): string {
  if (S.signed) return `<p class="ok">${icon("ui-check")} ${esc(t("wd_approved_by", { name: who(S.signed) }))}</p>`;
  const w = S.two;
  return card("two", t("wd_second"), !w ? `<p class="sub">${esc(t("wd_second_how"))}</p><div class="acts">${others().map((x) => `<button class="secondary" data-act="two:${x}">${esc(`${who(x)} · ${t(`role_${TEAM.find((y) => y.id === x)!.role}`)}`)}</button>`).join("")}</div>`
    : `<div class="dk-gate">${pinPad({ entered: w.pin.length, length: STAFF.lengthOf(w.who), wrong: STAFF.wrong.get(w.who) ?? 0, waitLeft: Math.max(0, Math.ceil(((STAFF.waitUntil.get(w.who) ?? 0) - Date.now()) / 1000)), pictures: GATE.pictures, sound: GATE.sound, title: t("dk_pin_for", { name: who(w.who) }) }, t, icon)}</div><div class="acts"><button class="secondary" data-act="two:">${esc(t("wd_cancel"))}</button></div>`);
}
const late = (word: string, w: "overdue" | "check_due" = "overdue"): string => alertTagHtml(t, w, word);
const flagTags = (p: string): string => D.flags(p).map((f) => alertTagHtml(t, "take_care", flagWord(f))).join("");
/** A patient who needs someone calls on whatever page people are, until somebody says what was done (LIVE ALERTS). */
let BOX: MedAlertBox | null = null; const BELL = new AlertBell();
const cards = (): AlertCard[] => D.danger(["nia", "ama"]).map((x) => ({ id: x.p, word: x.colour === "red" ? "urgent" : "please_check", text: t(x.colour === "red" ? "al_needs_now" : "al_needs_soon", { name: `${x.bed} ${name(x.p)}` }), st: x.st, minutes: x.st.waited, me: me(), name: who, num, when: time, answer: M.can(me(), "ward"), people: TEAM.filter((y) => M.can(y.id, "ward")), open: BOX?.id === x.p ? { what: BOX.what, text: S.f.al_text ?? "", missing: BOX.missing } : null }));
const calls = (): string => (hidden() ? "" : alertListHtml(t, cards(), num));
/** It sounds when it comes and at each call; never in the quiet duress view. A minute that passes is shown at once, but never while somebody types or while help outlines a part. */
let MINUTE = 0;
function ringNow(): void {
  if (!GATE.open || hidden()) return;
  const all = cards(), s = BELL.due(all); if (s) alertRing(feelFor(s, { quiet: false, silent: false, lowData: false }).tones, EMULATOR_REGISTER.sounds.volume_gain[loadPrefs().volume] ?? 0.06, s === "critical" ? "danger" : "work");
  if (now() !== MINUTE && !document.querySelector(".mo-found")) { MINUTE = now(); if (all.length) medMinuteDraw($("#screen"), draw); }
}
function beds(): string {
  const all = D.beds(), free = all.filter((b) => b.state === "free").map((b) => b.bed), nurse = M.can(me(), "bed");
  const row = (b: (typeof all)[number]): string => {
    if (b.p && hidden()) return line(b.bed, t("wd_b_taken"));
    if (b.p) { const f = D.facts(b.p)!; return `<li><button class="jb" data-act="one:${esc(b.p)}"><strong>${esc(`${b.bed} · ${name(b.p)}`)}</strong><span>${esc(who(D.nurse(b.p) ?? ""))}</span>${f.colour && f.colour !== "green" ? colourTag(f.colour) : ""}${f.late ? late(t("wd_doses_late", { n: num(f.late) })) : ""}${f.signs?.late ? late(t("wd_signs_due"), "check_due") : ""}${f.care.length ? late(t("wd_care_due"), "check_due") : ""}${flagTags(b.p)}${D.leaving(b.p) ? `<span class="tri tri-green">${esc(t("wd_may_leave"))}</span>` : ""}</button></li>`; }
    return line(b.bed, `${t(b.state === "free" ? "wd_b_free" : b.state === "to_clean" ? "wd_b_clean" : "wd_b_closed")}${b.why ? ` · ${b.why}` : ""}`, b.state === "to_clean" && M.can(me(), "clean") && !hidden() ? btn(`clean:${b.bed}`, t("wd_cleaned")) : b.state === "closed" && nurse && !hidden() ? btn(`reopen:${b.bed}`, t("wd_open")) : "");
  };
  return `<h2>${esc(t("wd_beds"))} <span class="count">${esc(`${t("wd_b_free")}: ${num(free.length)}`)}</span></h2>${notice()}<ul class="line" data-order="fixed" data-why="numbered">${all.map(row).join("")}</ul>
    ${nurse && !hidden() ? `${free.length ? card("new", t("wd_bring_in"), `<div class="inline">${field("name", t("wd_name"), t("wd_name_hint"), { max: 60 })}${choice("bed", t("wd_bed"), free, (x) => x)}${btn("admit", t("wd_add"), true)}</div>`) : ""}${free.length ? card("close", t("wd_close"), `<div class="inline">${choice("cbed", t("wd_bed"), free, (x) => x)}${field("cwhy", t("wd_reason"), t("wd_close_hint"), { max: 120 })}${btn("closebed", t("wd_close"))}</div>`) : ""}` : ""}`;
}
const ROUNDS: Record<string, number[]> = { "1": [480], "2": [480, 1200], "3": [360, 840, 1320], "4": [360, 720, 1080, 1320] };
const timesWord = (x: string): string => ROUNDS[x]!.map((m) => time(midnight(now()) + m)).join(", ");
function one(): string {
  const p = S.id, f = hidden() ? null : D.facts(p); if (!f) return beds();
  const w = D.signsDue(p); if (w && w.every % WHOUR === 0) S.f["every"] ??= String(w.every / WHOUR);
  const ward = M.can(me(), "ward"), doctor = M.can(me(), "prescribe"), last = M.of(p, "signs").at(-1), s = (last?.d.s ?? {}) as Record<string, number>, leave = D.leaving(p), free = D.beds().filter((b) => b.state === "free").map((b) => b.bed), plans = D.plans(p).filter((x) => D.doses(0, now() + 9 * 1440, p).some((d) => d.plan.id === x.id));
  return `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button><h2>${esc(`${f.bed} · ${name(p)}`)}</h2>${notice()}${allergies(p)}
    ${f.unseen ? alertNoteHtml(t, { word: "please_check", text: t("wd_unseen", { n: num(f.unseen) }) }) : ""}
    ${card("know", t("wd_know"), `<div class="acts" data-order="fixed" data-why="safety">${FLAGS.map((x) => `<button class="secondary" data-act="flag:${x}" aria-pressed="${f.flags.includes(x)}"${ward ? "" : " disabled"}>${esc(flagWord(x))}</button>`).join("")}</div>`)}
    ${card("signs", t("wd_signs"), `${last ? `<p class="acts">${last.d.colour ? colourTag(last.d.colour as MedColour) : ""}<span class="sub">${esc([s.pulse ? `${t("wd_pulse")}: ${num(s.pulse)}` : "", s.breaths ? `${t("wd_breaths")}: ${num(s.breaths)}` : "", time(last.at)].filter(Boolean).join(" · "))}</span></p>` : ""}${f.signs ? `<p class="acts">${f.signs.late ? late(t("wd_signs_due"), "check_due") : ""}<span class="sub">${esc(t("wd_next", { day: time(f.signs.due) }))}</span></p>` : ""}
    <div class="two">${field("pulse", t("wd_pulse"), num(80), { whole: true, max: 3 })}${field("breaths", t("wd_breaths"), num(16), { whole: true, max: 3 })}</div><p class="sub">${esc(t("wd_choose_colour"))}</p><div class="acts">${(["red", "orange", "yellow", "green"] as const).map((c) => `<button class="tri tri-${c} trib" data-act="colour:${c}" data-saves>${esc(colourWord(c))}</button>`).join("")}</div>
    <div class="inline">${choice("every", t("wd_every"), ["1", "2", "4", "8"], (x) => num(Number(x)))}${btn("watch", t("wd_save"))}</div>`)}
    ${card("meds", t("wd_medicines"), `${list(plans.map((x) => { const d = D.doses(now() - 60, now() + 1440, p).find((y) => y.plan.id === x.id && (y.state === "soon" || y.state === "now" || y.state === "late")); return line(x.rx.item, [x.dose, x.times.map((m) => time(midnight(now()) + m)).join(", ")].join(" · "), x.rx.stopped ? tag(t("wd_stopped")) : d?.state === "late" ? late(t("wd_late")) : d ? `<span class="sub">${esc(t("wd_next", { day: time(d.due) }))}</span>` : ""); }), t("wd_none"))}
    ${doctor ? `${S.warn.length ? `${alertNoteHtml(t, { word: "please_check", text: warnWords(S.warn), how: t("wd_warn_how") })}${field("pwhy", t("wd_reason"), t("wd_reason_hint"), { max: 200 })}` : ""}<div class="two">${choice("item", t("wd_medicines"), ITEMS, (x) => x)}${field("dose", t("wd_how_much"), t("wd_dose_hint"), { max: 80 })}${choice("times", t("wd_when"), Object.keys(ROUNDS), timesWord)}${field("days", t("wd_days"), num(5), { whole: true, max: 2 })}</div><div class="acts">${btn("plan", t("wd_prescribe"), true)}</div>
    ${plans.some((x) => !x.rx.stopped) ? `<div class="inline">${choice("splan", t("wd_stop"), plans.filter((x) => !x.rx.stopped).map((x) => x.id), (x) => plans.find((y) => y.id === x)?.rx.item ?? "")}${field("swhy", t("wd_reason"), t("wd_stop_hint"), { max: 200 })}${btn("stopplan", t("wd_stop"))}</div>` : ""}` : ""}`)}
    ${card("care", t("wd_care"), `${list(D.cares(p).map((c) => line(c.what, t("wd_next", { day: time(c.due) }), `${c.late ? late(t("wd_care_due"), "check_due") : ""}${ward ? `${btn(`caredone:${c.id}`, t("done"))}${btn(`careend:${c.id}`, t("wd_end"))}` : ""}`)), t("wd_none"))}
    ${ward ? `<div class="inline">${field("care", t("wd_care_what"), t("wd_care_hint"), { max: 80 })}${choice("cevery", t("wd_every"), ["2", "4", "8", "24"], (x) => num(Number(x)))}${btn("care", t("wd_add"))}</div>` : ""}`)}
    ${card("fluids", t("wd_fluids"), `<p>${esc(t("wd_fluids_day", { in: num(D.fluids(p).in), out: num(D.fluids(p).out) }))}</p>${f.food ? `<p><strong>${esc(t("wd_food"))}</strong> ${esc(f.food)}</p>` : ""}${ward ? `<div class="inline">${field("fin", t("wd_fluid_in"), num(250), { whole: true, max: 4 })}${field("fout", t("wd_fluid_out"), num(300), { whole: true, max: 4 })}${btn("fluid", t("wd_save"))}</div><div class="inline">${field("food", t("wd_food"), t("wd_food_hint"), { max: 80 })}${btn("food", t("wd_save"))}</div>` : ""}`)}
    ${card("leave", t("wd_leave"), !leave ? (doctor ? `<div class="acts">${btn("mayleave", t("wd_may_leave"))}</div>` : `<p class="sub">${esc(t("wd_doctor_first"))}</p>`) : `<ul data-order="fixed" data-why="steps">${[...HEALTH_REG.ward.leave_steps].map((x) => `<li class="row"><div><strong>${esc(stepWord(x))}</strong></div>${leave.done.includes(x) ? `<span class="tri tri-green">${icon("ui-check")}${esc(t("done"))}</span>` : ward ? btn(`step:${x}`, t("wd_ready")) : ""}</li>`).join("")}</ul>${M.can(me(), "bed") ? `<div class="acts">${btn("gone", t("wd_gone"), true)}</div>` : ""}`)}
    ${M.can(me(), "bed") ? `${free.length ? card("move", t("wd_move"), `<div class="inline">${choice("mbed", t("wd_bed"), free, (x) => x)}${btn("move", t("wd_move"))}</div>`) : ""}${card("anyway", t("wd_anyway"), `<div class="inline">${field("awhy", t("wd_reason"), t("wd_anyway_hint"), { max: 200 })}${btn("anyway", t("wd_gone"))}</div>`)}` : ""}
    ${card("band", t("wd_band"), `<div class="rxlabel"><strong>${esc(D.band(p) ?? "")}</strong><span>${esc(name(p))}</span></div><div class="acts"><button class="secondary" data-act="print">${esc(t("wd_print"))}</button></div>${S.printed === p ? `<p class="ok">${icon("ui-check")} ${esc(t("done"))}</p>` : ""}`)}`;
}
const doseTag = (d: MedDose): string => (d.state === "late" ? late(t("wd_late")) : M.needsTwo(d.plan.rx.item) ? tag(t("wd_second")) : "");
function round(): string {
  const all = hidden() ? [] : D.round();
  return `<h2>${esc(t("wd_round"))} <span class="count">${esc(num(all.length))}</span></h2>${notice()}${all.length ? `<ul class="line" data-order="fixed" data-why="safety">${all.map((d) => `<li><button class="jb" data-act="dose:${esc(d.plan.id)}@${d.due}"><strong>${esc(`${d.bed} · ${name(d.p)}`)}</strong><span>${esc(`${d.plan.rx.item} · ${time(d.due)}`)}</span>${doseTag(d)}${flagTags(d.p)}</button></li>`).join("")}</ul>` : `<p class="sub">${esc(t("wd_round_done"))}</p>`}`;
}
function dose(): string {
  const d = hidden() ? undefined : D.round().find((x) => x.plan.id === S.id && x.due === S.due); if (!d) return round();
  const r = d.plan.rx, news = r.asked ? [] : M.news(r), band = D.band(d.p)!, food = D.flags(d.p).includes("no_food"), others2 = D.beds().find((b) => b.p && b.p !== d.p)?.p, tries = [band, ...(others2 ? [D.band(others2)!] : [])].sort();
  const head = `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button><h2>${esc(`${d.bed} · ${name(d.p)}`)}</h2>${notice()}${allergies(d.p)}${card("what", r.item, `<p>${esc(d.plan.dose)}</p><p class="acts"><span class="sub">${esc(time(d.due))}</span>${doseTag(d)}</p>`)}`;
  const not = card("not", t("wd_not_given"), `<div class="inline">${choice("mwhy", t("wd_reason"), MISSED, missedWord)}${btn("missed", t("wd_not_given"))}</div>`);
  if (r.asked || news.length) return `${head}${alertNoteHtml(t, { word: "please_check", text: news.length ? `${t("wd_new_warning")}: ${warnWords(news)}` : t("wd_waits_doctor"), how: t("wd_ask") })}${not}`;
  if (S.band !== band) return `${head}${card("scan", t("wd_read_band"), `<div class="inline">${field("band", t("wd_band"), "W-WD-12", { max: 24 })}${btn("readband", t("wd_check"), true)}</div><p class="sub">${esc(t("wd_samples"))}</p><div class="acts" data-order="fixed" data-why="numbered">${tries.map((b) => `<button class="secondary" data-act="scan:${esc(b)}">${icon("ui-qr")}${esc(b)}</button>`).join("")}</div>`)}${not}`;
  return `${head}<p class="ok">${icon("ui-check")} ${esc(t("wd_right_person"))}</p>${food ? `${alertNoteHtml(t, { word: "take_care", text: flagWord("no_food") })}${tickBox("food", t("wd_food_ok"))}` : ""}${M.needsTwo(r.item) ? second() : ""}<div class="acts">${btn("give", t("wd_give"), true)}</div>${not}`;
}
const factLine = (p: string): string => { const f = D.facts(p)!; return `<p class="acts">${f.colour ? colourTag(f.colour) : ""}${f.late ? late(t("wd_doses_late", { n: num(f.late) })) : ""}${f.signs?.late ? late(t("wd_signs_due"), "check_due") : ""}${flagTags(p)}</p><p class="sub">${esc([f.allergies.length ? t("wd_allergic", { list: f.allergies.join(", ") }) : "", f.next ? `${f.next.plan.rx.item}: ${time(f.next.due)}` : "", f.tests ? t("wd_tests_open", { n: num(f.tests) }) : "", f.unseen ? t("wd_unseen", { n: num(f.unseen) }) : "", f.food, ...f.care].filter(Boolean).join(" · "))}</p>`; };
function shift(): string {
  const mine = hidden() ? [] : D.mine(me()), offers = hidden() ? [] : D.offers(me()), out = hidden() ? [] : D.offers().filter((x) => x.from === me()), next = TEAM.filter((x) => x.id !== me() && x.role === "nurse").map((x) => x.id), bed = (p: string): string => `${D.bedOf(p)} · ${name(p)}`;
  return `<h2>${esc(t("wd_shift"))}</h2><p class="sub">${esc(t("wd_shift_note"))}</p>${notice()}${offers.map((o) => card(`o${o.id.replace(":", "")}`, `${bed(o.p)}`, `<p class="sub">${esc(`${who(o.from)}: ${o.note}`)}</p>${factLine(o.p)}<div class="acts">${btn(`take:${o.id}`, t("wd_take_over"), true)}</div>`)).join("")}
    ${mine.length ? card("mine", t("wd_mine"), `${choice("next", t("wd_next_nurse"), next, who)}${mine.map((p) => { const o = out.find((x) => x.p === p); return `<div class="handrow"><h3>${esc(bed(p))}</h3>${factLine(p)}${o ? `<p class="acts">${tag(t("wd_waits_for", { name: who(o.to) }))}</p>` : field(`n_${p}`, t("wd_note"), t("wd_note_hint"), { max: 200 })}</div>`; }).join("")}${mine.some((p) => !out.some((o) => o.p === p)) ? `<div class="acts">${btn("offer", t("wd_hand_over"), true)}</div>` : ""}`) : `<p class="sub">${esc(`${t("wd_mine")}: ${num(0)}`)}</p>`}`;
}

const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
const WAIT = new PageWait();
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
const fresh = (): void => { S.msg = null; S.f = {}; S.band = ""; S.signed = ""; S.two = null; S.tick = {}; S.warn = []; S.printed = ""; };
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH[S.view], step: HOME[S.view] ? "one" : undefined } : null), state: S, keys: ["view", "id", "due"], draw: () => { fresh(); draw(); }, scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function draw(): void {
  const el = $("#screen"); if (!el) return;
  if (GATE.open && (!tabs().includes(tabOf(S.view)) || (hidden() && HOME[S.view]))) { S.view = "beds"; S.id = ""; }
  DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><strong>${esc(t("wd_title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { const T = tabs(), body = { beds, one, round, dose, shift, tasks: () => TODO.html() }[S.view](), n: Partial<Record<View, number>> = hidden() ? {} : { round: D.round().length, shift: D.offers(me()).length };
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${T.length > 1 ? `<nav class="acts" aria-label="${esc(t("wd_title"))}" data-order="fixed" data-why="most_used">${T.map((v) => `<button class="secondary" data-act="view:${v}" aria-pressed="${tabOf(S.view) === v}">${esc(tabWord(v))}${n[v] ? ` · ${esc(num(n[v]!))}` : ""}</button>`).join("")}</nav>` : ""}${hardwareLineHtml(t, HW)}${intakeSheetHtml(t, HW)}${calls()}${body}<p class="sub">${esc(t("wd_sample"))}</p></div>${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body; const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
  wireNotices(el); if (GATE.open) pageWaiting(WAIT, S, el, t, draw);
  if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen();
}
function back(): void { fresh(); if (TRAIL?.canBack()) TRAIL.back(); else { S.view = tabOf(S.view); S.id = ""; draw(); } }
const whole = (k: string): number | null => { const v = plain(S.f[k] ?? "").trim(); return /^\d{1,6}$/.test(v) ? Number(v) : null; };
const need = (k: string, text = t("wd_need")): void => { S.msg = { level: "error", text, how: t("wd_need_how"), field: `f_${k}` }; };
const fail = (text: string, how: string): void => { S.msg = { level: "error", text, how }; };
const done = (...k: string[]): void => { for (const x of k) delete S.f[x]; S.msg = { level: "success", text: t("wd_saved") }; };
/** Every refusal of the engine, in words and with what to do next. */
function refused(why: string): void {
  if (why === "second_person") fail(t("wd_second"), t("wd_second_how")); else if (why === "wrong_band") fail(t("wd_wrong_band"), t("wd_read_band")); else if (why === "too_soon") fail(t("wd_too_soon"), t("wd_ask")); else if (why === "no_food") fail(t("wd_tick_first"), t("wd_food_ok"));
  else if (why === "missing") fail(t("wd_missing"), (D.leaving(S.id)?.missing ?? []).map(stepWord).join(", ")); else if (why === "unseen_result") fail(t("wd_unseen", { n: num(D.facts(S.id)?.unseen ?? 1) }), t("wd_ask")); else if (why === "doctor_first") fail(t("wd_doctor_first"), t("wd_ask")); else fail(t("wd_changed"), t("wd_open_again"));
}
function readBand(code: string): void { const c = plain(code).trim().toUpperCase(), d = D.round().find((x) => x.plan.id === S.id && x.due === S.due); delete S.f.band; if (d && c === D.band(d.p)) { S.band = c; S.msg = null; } else refused("wrong_band"); }
function pinKey(x: string): void {
  const w = S.two; if (!w) return;
  if (x === "clear") w.pin = w.pin.slice(0, -1); else if (/^\d$/.test(x) && w.pin.length < STAFF.lengthOf(w.who)) w.pin += x;
  if (w.pin.length < STAFF.lengthOf(w.who)) return;
  const r = STAFF.signIn(w.who, w.pin, Date.now()); w.pin = ""; if (r.ok) { S.signed = w.who; S.two = null; S.msg = null; }
}
function act(a: string): void {
  if (a.startsWith("emk:")) { const [, k, v] = a.split(":"); if (k === "intake") HW.open(v!, "file"); else if (k === "paper") HW.open(v!, "paper"); else if (k === "fisample") HW.sample(v === "program" ? "program" : "good"); else if (k === "fisend") HW.send(S.online); else if (k === "ficlose") HW.close(); draw(); return; }
  if (GATE.act(a)) { if (!GATE.open) { fresh(); S.id = ""; S.view = "beds"; HW.close(); } draw(); return; }
  if (!GATE.open || (hidden() && !a.startsWith("view:"))) { draw(); return; }
  if (TODO.act(a)) return;
  { const r = medAlertAct(D, me(), a, S.f.al_text ?? ""); if (r) { BOX = r.box; if (!BOX) delete S.f.al_text; if (r.wrote) S.msg = null; tell(); draw(); return; } }
  const i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1), u = me(), p = S.id, f = (x: string): string => (S.f[x] ?? "").trim(), free = D.beds().filter((b) => b.state === "free").map((b) => b.bed);
  const go = (r: { ok: boolean; why?: string }, ...clear: string[]): boolean => { if (r.ok) { done(...clear); S.signed = ""; } else refused(r.why ?? ""); return r.ok; };
  if (k === "back") { back(); return; }
  if (k === "pin") { if (v === "pictures") GATE.pictures = !GATE.pictures; else if (v === "sound") GATE.sound = !GATE.sound; else pinKey(v); draw(); return; }
  if (k !== "plan") S.warn = [];
  if (k === "view") { fresh(); S.view = v as View; S.id = ""; }
  else if (k === "one") { fresh(); S.view = "one"; S.id = v; }
  else if (k === "dose") { fresh(); const j = v.lastIndexOf("@"); S.view = "dose"; S.id = v.slice(0, j); S.due = Number(v.slice(j + 1)); }
  else if (k === "two") S.two = v ? { who: v, pin: "", wrong: false } : null;
  else if (k === "clean") go(D.cleaned(u, v));
  else if (k === "reopen") go(D.reopen(u, v));
  else if (k === "closebed") { if (!f("cwhy")) need("cwhy"); else go(D.close(u, f("cbed") || free[0] || "", f("cwhy")), "cwhy", "cbed"); }
  else if (k === "admit") { if (!f("name")) need("name"); else { const r = M.register(u, { ref: `vault-${M.patients().length + 1}` }); if (r.ok) { NAMES[r.p] = f("name"); go(D.admit(u, r.p, f("bed") || free[0] || ""), "name", "bed"); } } }
  else if (k === "flag") go(D.flag(u, p, v, !D.flags(p).includes(v as (typeof FLAGS)[number])));
  else if (k === "colour") { const s: Record<string, number> = {}; for (const x of ["pulse", "breaths"]) { const n = whole(x); if (n === null && f(x)) { need(x, t("wd_need_whole")); draw(); return; } if (n !== null) s[x] = n; } go(M.signs(u, p, s, v as MedColour), "pulse", "breaths"); }
  else if (k === "watch") go(D.watch(u, p, Number(f("every") || "1") * WHOUR));
  else if (k === "care") { if (!f("care")) need("care"); else go(D.care(u, p, f("care"), Number(f("cevery") || "2") * WHOUR), "care", "cevery"); }
  else if (k === "caredone") go(D.careDone(u, p, v));
  else if (k === "careend") go(D.careEnd(u, p, v));
  else if (k === "food") { if (!f("food")) need("food"); else go(D.setFood(u, p, f("food")), "food"); }
  else if (k === "fluid") { const a = whole("fin"), b = whole("fout"), most = HEALTH_REG.ward.fluid_most_ml, bad = (x: string, n: number | null): boolean => (!!f(x) && (n === null || n < 1 || n > most)); if (bad("fin", a) || (!a && !b && !bad("fout", b))) need("fin", t("wd_need_whole")); else if (bad("fout", b)) need("fout", t("wd_need_whole")); else { if (a) go(D.fluid(u, p, "in", a), "fin"); if (b) go(D.fluid(u, p, "out", b), "fout"); } }
  else if (k === "plan") { const n = whole("days"); if (!f("dose")) need("dose"); else if (!n) need("days", t("wd_need_whole")); else if (S.warn.length && !f("pwhy")) need("pwhy"); else { const times = ROUNDS[f("times") || "1"]!, r = D.plan(u, p, { item: f("item") || ITEMS[0]!, dose: f("dose"), units: 1, times, days: n, gap: Math.min(240, Math.floor(1440 / times.length / 2)) }, f("pwhy") || undefined); if (!r.ok && "warnings" in r) { S.warn = r.warnings; S.msg = null; } else if (go(r, "dose", "days", "pwhy")) S.warn = []; } }
  else if (k === "stopplan") { if (!f("swhy")) need("swhy"); else go(D.stopPlan(u, f("splan") || D.plans(p).find((x) => !x.rx.stopped)?.id || "", f("swhy")), "swhy", "splan"); }
  else if (k === "mayleave") go(D.mayLeave(u, p));
  else if (k === "step") go(D.leaveStep(u, p, v));
  else if (k === "gone") { if (go(D.gone(u, p))) { S.view = "beds"; S.id = ""; } }
  else if (k === "anyway") { if (!f("awhy")) need("awhy"); else if (go(D.gone(u, p, f("awhy")), "awhy")) { S.view = "beds"; S.id = ""; } }
  else if (k === "move") go(D.move(u, p, f("mbed") || free[0] || ""), "mbed");
  else if (k === "print") { if (!HW.down("label_printer")) S.printed = p; }
  else if (k === "readband") { if (!f("band")) need("band"); else readBand(f("band")); }
  else if (k === "scan") { if (HW.down("scanner")) S.f.band = v; else readBand(v); }
  else if (k === "give") { if (go(D.give(u, S.id, S.due, { band: S.band, ...(S.signed ? { second: S.signed } : {}), food_ok: S.tick["food"] === true }))) { S.view = "round"; S.id = ""; S.band = ""; S.tick = {}; } }
  else if (k === "missed") { if (go(D.give(u, S.id, S.due, { missed: f("mwhy") || MISSED[0] }), "mwhy")) { S.view = "round"; S.id = ""; } }
  else if (k === "offer") { const to = f("next") || TEAM.find((x) => x.id !== u && x.role === "nurse")!.id; for (const x of D.mine(u)) if (!D.offers().some((o) => o.p === x)) { go(D.offer(u, x, to, f(`n_${x}`))); delete S.f[`n_${x}`]; } }
  else if (k === "take") go(D.takeOver(u, v));
  tell(); draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + DEV.control() + hardwarePanelHtml(t, HW);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "beds", "patient", "round", "dose", "controlled_medicine", "no_food", "new_warning", "shift", "leaving", "for_you"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); fresh(); S.view = "beds"; S.id = ""; draw(); return; }
    GATE.goAfterPin(() => { seed(); fresh(); S.id = ""; S.view = k === "round" || k === "shift" ? k : k === "for_you" ? "tasks" : "beds"; const p = (n: string): string => D.beds().find((b) => b.p && name(b.p) === n)!.p!;
      const open = (n: string, read = false): void => { const d = D.round().find((x) => name(x.p) === n); if (d) { S.view = "dose"; S.id = d.plan.id; S.due = d.due; if (read) S.band = D.band(d.p)!; } };
      if (k === "patient" || k === "leaving") { S.view = "one"; S.id = p(k === "patient" ? "Alma" : "Bea"); } if (k === "new_warning") M.allergy("nia", p("Omar"), "penicillin");
      if (k === "dose") open("Alma"); if (k === "controlled_medicine") open("Jean", true); if (k === "no_food") open("Omar", true); if (k === "new_warning") open("Omar");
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
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); TODO.tick(Date.now()); const el = document.getElementById("log"); if (el && S.ticks % 3 === 0) el.innerHTML = LOG.html(esc, chip, t("no_events")); if (GATE.tick()) draw(); ringNow(); }, 400);
  new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k), () => DM.touch());
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
watchNames(document.body, () => t);
