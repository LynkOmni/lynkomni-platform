/** LynkSentry control room (build section 7B; LOCATION UPDATE, master blueprint section 91, emulator sentry.control_room). Staff
 *  sign in with their own PIN and see every open incident, the most urgent first, with who has it. In an incident they say
 *  "I have it", write notes, hand it over to a named person with a note, and close it with an outcome and a note; a call for
 *  help is closed before the person says they are safe only by the owner or a manager. The record shows each step and how long
 *  it took. The screens run on the real engine (ts/src/sentrylive.ts LiveSentry). An alarm is never an accusation and LynkOmni
 *  never contacts the police by itself. Response plans, "are you safe?" checks and the review afterwards run on
 *  ts/src/sentryplans.ts LiveSentryPlans, and people sent out to work (polling staff, visits, deliveries) say they are fine at
 *  set times on ts/src/outteams.ts LiveTeams. The map shows only the business's
 *  own things with an open incident, its own places and the official warnings: never a person, and nothing of it is sent. Sample data only. */
import { alertNoteHtml, alertTagHtml } from "../../../ts/src/alertcard.js";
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
import { maHandOver, maReview } from "../../../ts/src/moveassist.js";
import { alertOften } from "../../../ts/src/alerts.js";
import { LiveHazards, LiveSos } from "../../../ts/src/sentryin.js";
import type { HzWarning } from "../../../ts/src/sentryin.js";
import { LiveSentryPlans } from "../../../ts/src/sentryplans.js";
import { FleetMap } from "../../../ts/src/fleetmap.js";
import type { FmShow } from "../../../ts/src/fleetmap.js";
import type { LocKept, LocPlace } from "../../../ts/src/location.js";
import { tkAt, tkLast, tkReplay, tkWays } from "../../../ts/src/trackmap.js";
import { LiveTeams } from "../../../ts/src/outteams.js";
import type { OtCarry, OtMember, OtTeam } from "../../../ts/src/outteams.js";
import { LiveSafetySay } from "../../../ts/src/safetysay.js";
import { LiveSafetyCall } from "../../../ts/src/safetycall.js";
import { SafetySayPages, sfyWeekday } from "../../../ts/src/safetysayview.js";
import type { SpCheck, SpLine, SpPlan, SpStep } from "../../../ts/src/sentryplans.js";
import type { SnIncident, SnKind, SnOutcome, SnStep } from "../../../ts/src/sentrylive.js";
import type { GdAlarmName } from "../../../ts/src/guardlive.js";
import { GUARDING } from "../../../ts/src/guarding.generated.js";


declare const DATA: Build & { brand: { body: string } };
type View = "board" | "incident" | "safe" | "plans" | "write" | "warnings" | "teams" | "map" | "say" | "duty";
const S: PanelState & { view: View; open: string; typed: string; drafted: string; msg: string; how: string; at: string; ticks: number; kind: SnKind; steps: SpStep[]; stepText: string; stepWho: string; stepMin: string; stepMust: boolean; well: string; better: string; action: string; actWho: string; actDays: string; tePlace: string; teCarry: string; teFirst: string; teSecond: string; teEvery: string; teHours: string; teHow: string } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "board", open: "", typed: "", drafted: "", msg: "", how: "", at: "", ticks: 0, kind: "theft", steps: [], stepText: "", stepWho: "manager", stepMin: "10", stepMust: true, well: "", better: "", action: "", actWho: "m1", actDays: "14", tePlace: "", teCarry: "ballots", teFirst: "p4", teSecond: "p5", teEvery: "60", teHours: "8", teHow: "" };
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
const NAME: Record<string, string> = { o1: "Grace", m1: "Eric", d1: "Jean", p2: "Amina", p3: "Paul", p4: "Chantal", p5: "Ibrahim", p6: "Rose" };
const THING: Record<string, string> = { u1: "Motorbike 3", u2: "Van 7", u3: "Trailer 2", u4: "Van 4", d1: "Jean", p2: "Amina", p3: "Paul", p4: "Chantal", p5: "Ibrahim", p6: "Rose" };   // sample names the business gave its own things
/** The sample's people in each place; whoever knows who is there hands in the names, never a position. */
const PLACES: Record<string, string[]> = { "Depot 1": ["d1", "p2", "p3", "p4"], "Depot 2": ["p5", "p6"] };
let ago = 0;                                                                     // the sample's plan began a while ago, so one step is late
const now = (): number => Math.floor(Date.now() / 1000) - ago;
const me = (): string => (GATE.role() === "owner" ? "o1" : "m1");
let X = new LiveSentry(PEOPLE, now);
let P = new LiveSentryPlans(X), Q = new LiveSos(X), H = new LiveHazards(now), O = new LiveTeams(X);
/** Where the business's own places are: read to see which warning touches them and to show them on the map, never kept by LynkSentry. */
const SCR_HUB: LocPlace = [-1_286_400, 36_817_200], WHERE: { what: string; place: LocPlace }[] = [{ what: "Depot 1", place: SCR_HUB }, { what: "Depot 2", place: [SCR_HUB[0] + 20_000, SCR_HUB[1]] }];
const feed = (quietDay = false): void => { H = new LiveHazards(now); const n = now(); if (quietDay) { H.take([], n - 90_000); return; }
  const w = (id: string, severity: HzWarning["severity"], event: HzWarning["event"], title: string, advice: string, radius_m: number): HzWarning => ({ id, event, severity, title, advice, source: t("scr_hz_eg_source"), made: n - 1800, from: n - 600, until: n + 4 * 3600, area: [{ shape: "circle", lat: SCR_HUB[0], lon: SCR_HUB[1], radius_m }] });
  H.take([w("w1", "severe", "flood", t("scr_hz_eg_flood"), t("scr_hz_eg_flood_do"), 1000), w("w2", "moderate", "weather", t("scr_hz_eg_wind"), "", 50_000)]); H.touch(WHERE); };
function seed(): void {
  X = new LiveSentry(PEOPLE, now); X.chain = ["m1", "o1"]; P = new LiveSentryPlans(X); Q = new LiveSos(X); O = new LiveTeams(X); ago = 0; S.tePlace = ""; S.teHow = ""; S.teFirst = "p4"; S.teSecond = "p5"; S.teCarry = "ballots"; S.teEvery = "60"; S.teHours = "8";
  const t0 = now(), lv = (a: GdAlarmName) => GUARDING.alarms[a].level;
  const up = (id: string, about: string, alarm: GdAlarmName, ago: number): string => X.raise({ id, about, alarm, level: lv(alarm), t: t0 - ago }).id ?? "";
  up("a1", "u1", "moved_without_owner", 300); up("a2", "u1", "tamper", 200);     // one incident with two alarms, nobody has it yet
  const van = up("a3", "u2", "zone_breach", 500); X.hasIt(van, "m1");            // a warning Eric already has
  Q.press({ source: "phone", from: "d1", t: t0 - 60, way: "internet" });         // a call for help: everyone is told at once
  up("a5", "u3", "shock", 900);                                                  // a notice: kept, wakes nobody
  const old = up("a6", "u4", "door_opened", 4000); X.hasIt(old, "o1"); X.close(old, "o1", "false_alarm", t("scr_note_hint"));
  P.approve(P.write("theft", "m1", [{ text: t("scr_pl_hint"), role: "manager", within_s: 300, must: true }, { text: t("scr_rv_hint"), role: "owner", within_s: 3600, must: true }]).id ?? "", "o1");
  P.write("crash", "m1", [{ text: t("scr_pl_hint"), role: "manager", within_s: 120, must: true }]);     // a draft waiting for Grace
  ago = 400; P.follow(); ago = 0;
  const c = P.askSafe("Depot 1", "m1", PLACES["Depot 1"]!).id ?? "";
  feed();
  P.answer(c, "p2", "safe"); P.answer(c, "p3", "safe"); P.answer(c, "d1", "need_help");
  seedSay();
}
/** Two sample teams: one at a polling place where Paul has not been heard from, one that was asked and has not agreed yet. */
function seedTeams(): void {
  const at = Math.floor(Date.now() / 1000);
  ago = 8000;                                                                    // they left 8,000 s ago and say they are fine every hour
  const a = O.plan("m1", { kind: "vote", carry: "ballots", place: t("scr_te_eg"), people: ["p2", "p3"], every_s: 3600, back_by: at + 14_400 }).id!;
  O.agree(a, "p2"); O.agree(a, "p3"); O.leave(a, "m1"); O.say(a, "p3", "fine", "text", at - 5000);
  ago = 500; O.tick(); O.say(a, "p2", "fine", "app", at - 600);                    // Paul was due 1,400 s ago: raised 800 s ago
  ago = 0; O.tick();
  O.plan("m1", { kind: "visit", carry: "nothing", place: "Depot 2", people: ["p6"], every_s: 3600, back_by: at + 10_800 });
}
/** Where the business's own trackers last were, handed in by LynkMotion or LynkGuard for things only, never for people. Sample ways. */
function keptOf(about: string): LocKept[] {
  const from: Record<string, readonly [number, number, readonly number[]]> = { u1: [4000, 5000, [0, 1, 2, 3, 4]], u2: [-3000, 2000, [0, 1, 2, 9, 10, 11]], u3: [500, 300, [0]] }, w = from[about]; if (!w) return [];
  const t0 = Math.floor(Date.now() / 1000) - 60 * (w[2].at(-1)! + 2); return w[2].map((m, i) => ({ device: about, seq: i, t: t0 + m * 60, lat: SCR_HUB[0] + w[0] + m * 420, lon: SCR_HUB[1] + w[1] + m * 560, acc_m: 9, state: "ok" as const }));
}
const MAP = new FleetMap({ t: (k, v) => t(k, v), all: () => t("scr_mp_all"), dark: () => S.dark, locale: () => C.locale(), home: () => ({ country: C.pack().sample ? "" : C.pack().code, zone: C.pack().tz }) });
/** Things with an open incident, own places and the warnings' areas; the newest incident's own way can be played again. */
function onMap(): FmShow {
  const open = shown().filter((i) => !i.closed && !NAME[i.about]), things = open.flatMap((i) => { const x = tkLast(keptOf(i.about)); return x ? [{ i, at: tkAt(x) }] : []; }), last = things.at(-1), way = last ? keptOf(last.i.about) : [], replay = tkReplay(way), zones = GATE.limited ? [] : H.live().flatMap((w) => w.area.flatMap((z) => (z.shape === "corridor" ? [] : [z])));
  const marks = [...things.map(({ i, at }) => ({ id: i.id, layer: "things", at, text: THING[i.about] ?? "", look: "moving" as const, press: { act: `open:${i.id}`, name: `${THING[i.about] ?? ""}, ${kindWord(i.kind)}, ${whoHas(i)}`, on: false } })), ...WHERE.map((p, n) => ({ id: `p${n}`, layer: "places", at: p.place, text: p.what, look: "word" as const }))];
  return { key: `${open.map((i) => i.id).join()}/${GATE.limited}`, label: t("scr_mp_tab"), marks, paths: way.length ? tkWays(way, 300) : [], zones, zone_layers: zones.map(() => "warnings"), fit: marks.map((m) => m.at), offer: { near: false, layers: [{ id: "things", name: t("scr_mp_things") }, { id: "places", name: t("scr_mp_places") }, { id: "warnings", name: t("scr_hz_tab") }], ...(replay && last ? { replay: { ...replay, gap_s: 300, say: () => THING[last.i.about] ?? "" } } : {}) } };
}
const mapView = (): string => `${tabs()}<h2>${esc(t("scr_mp_tab"))}</h2><p class="sub">${esc(t("scr_mp_rule"))}</p><div data-map></div>`;
const inc = (): SnIncident | undefined => X.incident(S.open);
const kindWord = (k: SnKind): string => t(k === "theft" ? "scr_k_theft" : k === "tamper" ? "scr_k_tamper" : k === "crash" ? "scr_k_crash" : k === "sos" ? "scr_k_sos" : k === "custody" ? "scr_k_custody" : "scr_k_other");
const alarmWord = (a: string): string => t(a === "moved_without_owner" ? "scr_a_moved_without_owner" : a === "towed" ? "scr_a_towed" : a === "after_hours" ? "scr_a_after_hours" : a === "zone_breach" ? "scr_a_zone_breach" : a === "tamper" ? "scr_a_tamper" : a === "jamming" ? "scr_a_jamming" : a === "power_cut" ? "scr_a_power_cut" : a === "seal_broken" ? "scr_a_seal_broken" : a === "door_opened" ? "scr_a_door_opened" : a === "shock" ? "scr_a_shock" : a === "gone_silent" ? "scr_a_gone_silent" : a === "crash" ? "scr_a_crash" : "scr_a_sos");
const outcomeWord = (o: SnOutcome): string => t(o === "found" ? "scr_o_found" : o === "resolved" ? "scr_o_resolved" : o === "false_alarm" ? "scr_o_false_alarm" : "scr_o_handed_to_police");
const level = (i: SnIncident): string => alertTagHtml(t, i.kind === "sos" ? "sos" : i.level === "urgent" ? "urgent" : "please_check");
const stepWord = (s: SnStep, i?: SnIncident): string => (s.what === "alarm" ? (s.text === "gone_silent" && i && NAME[i.about] ? t("scr_a_not_heard") : alarmWord(s.text)) : s.what === "safe" && i && i.kind !== "sos" ? t("scr_te_heard") : s.what === "told" ? t("scr_s_told", { name: NAME[s.text] ?? "" }) : s.what === "has_it" ? t("scr_s_has_it", { name: NAME[s.by] ?? "" }) : s.what === "still" ? t("scr_s_has_it", { name: NAME[s.by] ?? "" }) : s.what === "accepted" ? t("scr_s_handed") : s.what === "quiet" ? t("al_again", { name: NAME[s.text] ?? "" }) : s.what === "handed" ? `${t("al_passing", { name: NAME[s.text.split(":")[0] ?? ""] ?? "" })}${s.text.includes(": ") ? ` · ${s.text.slice(s.text.indexOf(": ") + 2)}` : ""}` : s.what === "safe" ? t("scr_safe") : s.what === "closed" ? `${t("ppl_sv_state_closed")} · ${s.text}` : s.text);
const PATH: Record<View, string> = { board: "/protection/incidents", incident: "/protection/incidents", safe: "/protection/incidents", plans: "/protection/incidents", write: "/protection/incidents", warnings: "/protection/incidents", teams: "/protection/incidents", map: "/protection/incidents", say: "/protection/incidents", duty: "/protection/incidents" };
const shown = (): SnIncident[] => (GATE.limited ? [] : X.incidents);

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH[S.view] }),
  entries: (): Entry[] => [{ id: "board", kind: "action", title: t("scr_board"), act: "view:board" }, { id: "safe", kind: "action", title: t("scr_sf_tab"), act: "view:safe" }, { id: "teams", kind: "action", title: t("scr_te_tab"), act: "view:teams" }, { id: "plans", kind: "action", title: t("scr_pl_tab"), act: "view:plans" }, { id: "warnings", kind: "action", title: t("scr_hz_tab"), act: "view:warnings" }, { id: "map", kind: "action", title: t("scr_mp_tab"), act: "view:map" }, { id: "say", kind: "action", title: t("sy_tab"), act: "view:say" }, { id: "duty", kind: "action", title: t("sy_duty_tab"), act: "view:duty" },
    ...shown().map((i): Entry => ({ id: i.id, kind: "order", title: THING[i.about] ?? "", subtitle: kindWord(i.kind), act: `open:${i.id}` }))],
  account: () => sampleAccount(t, GATE.role() || "manager", ["manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
const tabs = (): string => `<div class="acts" role="group" aria-label="${esc(t("scr_board"))}">${([["board", "scr_board"], ["safe", "scr_sf_tab"], ["plans", "scr_pl_tab"], ["teams", "scr_te_tab"], ["say", "sy_tab"], ["duty", "sy_duty_tab"], ["warnings", "scr_hz_tab"], ["map", "scr_mp_tab"]] as const).map(([v, w]) => `<button class="secondary" data-act="view:${v}" aria-pressed="${S.view === v}">${esc(t(w))}</button>`).join("")}</div>`;
const roleWord = (r: string): string => t(r === "owner" ? "role_owner" : "role_manager");
const problem = (at: string): string => (S.msg && S.at === at ? noticeHtml(t, { level: "error", text: S.msg, how: S.how, ...(at ? { field: at } : {}) }) : "");
const box = (id: string, key: string, label: string, hint: string, value: string, extra = ""): string => `<label class="field" for="${id}"><span>${esc(label)}</span><input id="${id}" data-field="${key}" value="${esc(value)}" placeholder="${esc(hint)}" autocomplete="off"${extra}></label>`;
const choice = (id: string, key: string, label: string, list: readonly (readonly [string, string])[], value: string): string => `<label class="field" for="${id}"><span>${esc(label)}</span><select id="${id}" data-field="${key}" data-order="fixed" data-why="time_size">${list.map(([v, w]) => `<option value="${esc(v)}"${v === value ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></label>`;

// ---- messages, who is on duty and drills (ts/src/safetysay.ts LiveSafetySay): only totals, never who read or answered ----
/** The languages the sample's people chose in their own account. */
const SPEAKS: Record<string, string> = { p2: "sw", p5: "fr" };
let Y = new LiveSafetySay(X, () => PLACES);
/** The practice call partner: phones ring here only; after a moment the first people press 1 and one does not answer. */
let CALL: LiveSafetyCall;
/** A phone answered. While somebody types, only the numbers change, so nothing under their fingers is drawn again. */
const callMoved = (): void => { const at = document.activeElement, tiles = $("#screen").querySelector("#syc-call")?.closest("section")?.querySelector(".tiles"); if (CALL.open() && tiles && at && $("#screen").contains(at) && /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName)) tiles.innerHTML = SAY.callTiles(); else draw(); };
const freshCall = (): LiveSafetyCall => { let n = 0; const made: LiveSafetyCall = new LiveSafetyCall(X, (p) => Y.who(p), () => Y.on(now()).map((d) => d.who), (r) => { const i = n++; window.setTimeout(() => { if (made !== CALL) return; CALL.back(r.call, r.leg, i % 3 === 2 ? "no_answer" : "pressed_1"); if (S.view === "say") callMoved(); }, 1200 + i * 700); return true; }); return made; };
const SAYF: Record<string, string> = {};
const SAY = new SafetySayPages({ t, esc: (s) => esc(String(s)), f: SAYF, me: () => me(), name: (p) => NAME[p] ?? "", people: () => PEOPLE.filter((p) => p.role !== "driver").map((p) => [p.id, NAME[p.id] ?? ""] as const), zone: () => C.pack().tz, when: (s) => `${C.date(s * 1000)} ${C.clock(s * 1000)}`, day: (s) => C.date(s * 1000), lang: () => S.lang, langs: () => Object.keys(DATA.i18n).map((l) => [l, DATA.i18n[l]?.native ?? l] as const), notice: (at) => problem(at), problem: (at, text, how) => { S.at = at; S.msg = text; S.how = t(how ?? "fd_type_again"); }, box: (...a) => box(...a), choice: (...a) => choice(...a) }, () => Y, () => CALL);
CALL = freshCall();
SAY.shifts = () => { const n = now(); return [{ who: "o1", from: n + 6 * 3600, to: n + 14 * 3600 }, { who: "m1", from: n + 14 * 3600, to: n + 22 * 3600 }]; };
/** Sample texts, one of them sent, a drill that is over and one that is running. */
function seedSay(): void {
  for (const k of Object.keys(SAYF)) delete SAYF[k]; CALL = freshCall();
  const dead = new Set(["p4"]), got: { person: string; slip: string }[] = [];
  Y = new LiveSafetySay(X, () => PLACES, (p) => SPEAKS[p] ?? S.lang, (g) => { if (g.way === "app" && dead.has(g.person)) return false; got.push(g); return true; }); Y.weekday = (s) => sfyWeekday(s, C.pack().tz);
  const words = { [S.lang]: { text: t("sy_text_eg"), answers: t("sy_answers_eg").split(/[,،、,]/).map((x) => x.trim()) } }, fire = Y.write("m1", { name: t("sy_name_eg"), kind: "fire", main: S.lang, words }).id!; Y.check("o1", fire); Y.write("m1", { name: t("sy_k_weather"), kind: "weather", main: S.lang, words });
  ago = 86_400 * 91; const d = Y.startDrill("m1", "Depot 1", 4, fire).id!; ago -= 260; Y.counted("m1", d, 4); Y.end("m1", Y.sent[0]!.id); Y.sent = []; Y.setEvery("m1", "Depot 1", 90);
  ago = 240; const m = Y.send("m1", fire, { places: ["Depot 1"], practice: false, screens: true, paid: false, at: null, every: [] }).id!; got.slice(-3).forEach((g, i) => { if (i < 2) Y.back(m, g.slip, i); }); ago = 0;
  Y.startDrill("m1", "Depot 2", 2); Y.addDuty("m1", "m1", now() - 3600, 5); Y.send("m1", fire, { places: [], practice: true, screens: true, paid: false, at: now() + 3 * 86_400, every: [Y.weekday(now() + 3 * 86_400)] });
}
const sayView = (): string => `${tabs()}<h2>${esc(t("sy_tab"))}</h2>${GATE.limited ? "" : SAY.sayPage()}`;
const dutyView = (): string => `${tabs()}<h2>${esc(t("sy_duty_tab"))}</h2>${GATE.limited ? "" : SAY.dutyPage()}`;

// ---- are you safe? ----
function safeCard(c: SpCheck): string {
  const n = P.count(c.id)!, tile = (w: string, k: number, cls = ""): string => `<div class="tile ${cls}"><strong>${k}</strong><span>${esc(w)}</span></div>`;
  const rank = (p: string): number => (c.answers[p]?.answer === "need_help" ? 0 : c.answers[p] ? 2 : 1);
  const people = [...c.asked].sort((a, b) => rank(a) - rank(b)).map((p) => { const a = c.answers[p];
    return `<li class="row"><div><strong>${esc(NAME[p] ?? "")}</strong><span class="sub">${esc(a ? `${C.clock(a.t * 1000)}${a.by === p ? "" : ` · ${t("scr_sf_spoke_by", { name: NAME[a.by] ?? "" })}`}` : "")}</span></div><span class="lvl ${a ? (a.answer === "safe" ? "" : "urgent") : "warning"}">${esc(t(a ? (a.answer === "safe" ? "scr_sf_safe" : "scr_sf_help") : "scr_sf_none"))}</span>${a || c.ended !== null ? "" : `<button class="secondary" data-act="spoke:${c.id}:${p}">${esc(t("scr_sf_spoke"))}</button>`}</li>`; });
  return `<section class="card" aria-labelledby="s_${c.id}"><h3 id="s_${c.id}">${esc(c.about)} · ${esc(C.clock(c.opened * 1000))}</h3>
    <div class="tiles">${tile(t("scr_sf_asked"), n.asked)}${tile(t("scr_sf_safe"), n.safe)}${tile(t("scr_sf_help"), n.need_help, n.need_help ? "bad" : "")}${tile(t("scr_sf_none"), n.no_answer)}</div>
    <ul data-order="fixed" data-why="safety">${people.join("")}</ul>${c.ended === null ? `<div class="acts"><button class="secondary" data-act="endsafe:${c.id}">${esc(t("scr_sf_end"))}</button></div>` : `<span class="tag">${esc(t("ppl_sv_state_closed"))}</span>`}</section>`;
}
function safeView(): string {
  const busy = (p: string): boolean => P.checks.some((c) => c.ended === null && c.about === p);
  const ask = Object.keys(PLACES).filter((p) => !busy(p)).map((p) => `<button class="primary" data-act="asksafe:${esc(p)}">${esc(t("scr_sf_ask", { place: p }))}</button>`).join("");
  return `${tabs()}<h2>${esc(t("scr_sf_tab"))}</h2><p class="sub">${esc(t("scr_sf_lead"))}</p>${GATE.limited ? "" : `<div class="acts">${ask}</div>${[...P.checks].reverse().map(safeCard).join("")}`}`;
}

// ---- official warnings (ts/src/sentryin.ts LiveHazards): shown in their source's own words, never as "no danger" ----
function warnCard(w: HzWarning): string {
  const at = (how: "inside" | "near"): string => H.hits.filter((h) => h.warning === w.id && h.how === how).map((h) => h.what).join(", "), inside = at("inside"), near = at("near");
  const busy = (p: string): boolean => P.checks.some((c) => c.ended === null && c.about === p);
  const ask = H.tell().filter((h) => h.warning === w.id && PLACES[h.what] && !busy(h.what)).map((h) => `<button class="primary" data-act="asksafe:${esc(h.what)}">${esc(t("scr_sf_ask", { place: h.what }))}</button>`).join("");
  return `<section class="card" aria-labelledby="w_${esc(w.id)}"><h3 id="w_${esc(w.id)}" dir="auto">${esc(w.title)}</h3><p><span class="lvl ${w.severity === "severe" || w.severity === "extreme" ? "urgent" : "warning"}">${esc(t(w.severity === "extreme" ? "scr_hz_extreme" : w.severity === "severe" ? "scr_hz_severe" : w.severity === "moderate" ? "scr_hz_moderate" : "scr_hz_minor"))}</span></p>
    ${w.advice ? `<p dir="auto">${esc(w.advice)}</p>` : ""}${inside ? `<p><strong>${esc(t("scr_hz_inside", { list: inside }))}</strong></p>` : ""}${near ? `<p>${esc(t("scr_hz_near", { list: near }))}</p>` : ""}<p class="sub"><bdi>${esc(w.source)}</bdi> · ${esc(C.clock(w.made * 1000))} · ${esc(t("scr_hz_until", { time: C.clock(w.until * 1000) }))}</p>${ask ? `<div class="acts">${ask}</div>` : ""}</section>`;
}
function warningsView(): string {
  const list = H.live();
  return `${tabs()}<h2>${esc(t("scr_hz_tab"))}</h2><p class="sub">${esc(t("scr_hz_lead"))}</p>${H.stale() ? noticeHtml(t, { level: "warning", text: t("scr_hz_old") }) : ""}${GATE.limited ? "" : list.map(warnCard).join("") || (H.stale() ? "" : `<p class="sub">${esc(t("scr_hz_none"))}</p>`)}`;
}
/** What the people helping must know about how the call for help came in. */
function sosPart(i: SnIncident): string {
  const c = Q.about(i.id); if (!c) return "";
  const from = c.source === "phone" ? t("scr_so_phone") : c.source === "tracker" ? t("scr_so_tracker") : c.source === "button" ? t("scr_so_button") : c.source === "basic_phone" ? t("scr_so_basic") : t("scr_so_other", { name: NAME[c.by ?? ""] ?? "" });
  return `${c.quiet && !i.closed ? alertNoteHtml(t, { word: "take_care", text: t("scr_so_silent"), how: t("scr_so_silent_how") }) : ""}${c.forced ? alertNoteHtml(t, { word: "take_care", text: t("scr_so_forced") }) : ""}<p class="sub">${esc(from)} · ${esc(C.clock(c.pressed * 1000))}${c.late_s ? ` · ${esc(t("scr_so_late", { n: Math.round(c.late_s / 60) }))}` : ""}</p>`;
}

// ---- people sent out to work (ts/src/outteams.ts LiveTeams): only the time they were heard from, never where they are ----
const carryWord = (c: OtCarry): string => t(c === "ballots" ? "scr_te_ballots" : c === "cash" ? "scr_te_cash" : "scr_te_nothing");
function mateRow(x: OtTeam, m: OtMember): string {
  const st = O.state(x.id, m.id)!, due = O.due(x.id, m.id), last = m.heard.at(-1), name = NAME[m.id] ?? "";
  const word = t(st === "help" ? "scr_sf_help" : st === "late" || st === "urgent" ? "scr_te_late" : st === "due" ? "scr_sf_none" : st === "fine" ? "scr_te_fine" : st === "back" ? "scr_te_back" : "scr_sf_asked");
  const sub = [last && last.what !== "left" ? `${C.clock(last.t * 1000)}${last.by === m.id ? "" : ` · ${t("scr_sf_spoke_by", { name: NAME[last.by] ?? "" })}`}` : "", due !== null && st === "fine" ? t("scr_te_next", { time: C.clock(due * 1000) }) : ""].filter(Boolean).join(" · ");
  const acts = x.ended || x.left === null || m.back !== null ? "" : `<div class="acts">${st === "fine" ? "" : `<button class="secondary" data-act="tefine:${x.id}:${m.id}" data-saves>${esc(t("scr_te_spoke", { name }))}</button>`}<button class="secondary" data-act="teback:${x.id}:${m.id}" data-saves>${esc(t("scr_te_isback", { name }))}</button></div>`;
  return `<li class="row"><div><strong>${esc(name)}</strong><span class="sub">${esc(sub)}</span>${acts}</div><span class="lvl ${st === "help" || st === "urgent" || st === "late" ? "urgent" : st === "due" ? "warning" : ""}">${esc(word)}</span></li>`;
}
function teamCard(x: OtTeam): string {
  const rank = (m: OtMember): number => ["help", "urgent", "late", "due", "fine", "asked", "back"].indexOf(O.state(x.id, m.id) ?? "back");
  const open = !x.ended && x.left !== null, busy = x.members.some((m) => m.incident);
  return `<section class="card" aria-labelledby="t_${x.id}"><h3 id="t_${x.id}" dir="auto">${esc(x.place)}</h3><p class="sub">${esc(carryWord(x.carry))} · ${esc(t("scr_te_minutes"))}: ${x.every / 60}</p>
    <ul data-order="fixed" data-why="safety">${[...x.members].sort((a, b) => rank(a) - rank(b)).map((m) => mateRow(x, m)).join("")}</ul>
    ${open ? `${problem(`how_${x.id}`)}${box(`how_${x.id}`, "teHow", t("scr_te_how"), t("scr_te_how_eg"), S.teHow)}${busy ? `<p class="sub">${esc(t("scr_rule"))}</p>` : ""}<div class="acts"><button class="link" data-act="teend:${x.id}" data-saves>${esc(t("scr_te_end"))}</button></div>` : x.ended ? `<span class="tag">${esc(t("ppl_sv_state_closed"))}</span>` : ""}</section>`;
}
function teamsView(): string {
  const people = Object.keys(NAME).filter((p) => p.startsWith("p")).map((p) => [p, NAME[p]!] as const);
  return `${tabs()}<h2>${esc(t("scr_te_tab"))}</h2><p class="sub">${esc(t("scr_te_lead"))}</p>${GATE.limited ? "" : `${[...O.teams].sort((a, b) => Number(!!a.ended) - Number(!!b.ended)).map(teamCard).join("")}
    <section class="card" aria-labelledby="te_new"><h3 id="te_new">${esc(t("scr_te_plan"))}</h3>${problem("tePlace")}${box("tePlace", "tePlace", t("scr_te_place"), t("scr_te_eg"), S.tePlace)}
      ${choice("teCarry", "teCarry", t("scr_te_carry"), (["ballots", "cash", "nothing"] as const).map((c) => [c, carryWord(c)] as const), S.teCarry)}
      ${choice("teFirst", "teFirst", t("scr_te_first"), people, S.teFirst)}${choice("teSecond", "teSecond", t("scr_te_second"), [["", t("scr_te_alone")], ...people], S.teSecond)}
      ${choice("teEvery", "teEvery", t("scr_te_minutes"), ["15", "30", "60", "120", "240"].map((n) => [n, n] as const), S.teEvery)}${choice("teHours", "teHours", t("scr_te_hours"), ["2", "4", "8", "12", "24"].map((n) => [n, n] as const), S.teHours)}
      <div class="acts"><button class="primary" data-act="teplan" data-saves>${esc(t("scr_te_ask"))}</button></div></section>`}`;
}

// ---- response plans ----
const stepLine = (s: SpStep): string => `<strong>${esc(s.text)}</strong><span class="sub">${esc(roleWord(s.role))} · ${esc(t("scr_pl_minutes"))}: ${s.within_s / 60}${s.must ? ` · ${esc(t("scr_pl_must"))}` : ""}</span>`;
const planCard = (p: SpPlan): string => `<section class="card" aria-labelledby="p_${p.id}"><h3 id="p_${p.id}">${esc(kindWord(p.kind))} · ${esc(t("ppl_sv_version", { n: p.version }))}</h3><span class="tag">${esc(t(p.state === "draft" ? "ppl_sv_state_draft" : p.state === "approved" ? "ppl_sv_state_approved" : "scr_pl_replaced"))}</span>${problem(p.id)}
    <ol>${p.steps.map((s) => `<li class="row"><div>${stepLine(s)}</div></li>`).join("")}</ol>${p.state === "draft" ? `<div class="acts"><button class="primary" data-act="okplan:${p.id}">${esc(t("ppl_sv_approve"))}</button></div>` : p.state === "approved" ? `<div class="acts"><button class="secondary" data-act="newplan:${p.kind}">${esc(t("scr_pl_new"))}</button></div>` : ""}</section>`;
function plansView(): string {
  const kinds: SnKind[] = ["theft", "tamper", "crash", "sos", "custody", "other"], none = kinds.filter((k) => !P.plans.some((p) => p.kind === k));
  const list = [...P.plans].sort((a, b) => (a.state === "draft" ? 0 : a.state === "approved" ? 1 : 2) - (b.state === "draft" ? 0 : b.state === "approved" ? 1 : 2));
  return `${tabs()}<h2>${esc(t("scr_pl_tab"))}</h2><p class="sub">${esc(t("scr_pl_lead"))}</p>${GATE.limited ? "" : `${list.map(planCard).join("")}${none.length ? `<section class="card" aria-labelledby="p_new"><h3 id="p_new">${esc(t("ntf_new"))}</h3><div class="acts">${none.map((k) => `<button class="secondary" data-act="newplan:${k}">${esc(kindWord(k))}</button>`).join("")}</div></section>` : ""}`}`;
}
function writeView(): string {
  const last = P.plans.filter((p) => p.kind === S.kind).length;
  return `${backLink()}<h2>${esc(kindWord(S.kind))} · ${esc(t("ppl_sv_version", { n: last + 1 }))}</h2>
    ${S.steps.length ? `<ol class="card">${S.steps.map((s, n) => `<li class="row"><div>${stepLine(s)}</div><button class="secondary" data-act="rmstep:${n}">${esc(t("ppl_sv_remove"))}</button></li>`).join("")}</ol>` : ""}
    <section class="card">${problem("stText")}${box("stText", "stepText", t("scr_pl_step"), t("scr_pl_hint"), S.stepText)}
      ${choice("stWho", "stepWho", t("scr_pl_who"), [["manager", roleWord("manager")], ["owner", roleWord("owner")]], S.stepWho)}
      ${box("stMin", "stepMin", t("scr_pl_minutes"), "10", S.stepMin, ' inputmode="numeric"')}
      <div class="acts"><button class="secondary" data-act="must" aria-pressed="${S.stepMust}">${esc(t("scr_pl_must"))}</button><button class="secondary" data-act="addstep" data-saves>${esc(t("scr_pl_add"))}</button></div></section>
    ${S.steps.length ? `<div class="acts"><button class="primary" data-act="saveplan" data-saves>${esc(t("scr_pl_save"))}</button></div>` : ""}`;
}
/** LynkAssist's skill in LynkSentry: it puts a draft from the record in the box; a person checks and keeps it. */
const writeForMe = (what: "draftnote" | "draftreview", drafted: boolean): string => `<div class="acts"><button class="link" data-act="${what}">${icon("product-assist")} ${esc(t("ppl_sv_write_it"))}</button></div>${drafted ? `<p class="sub">${esc(t("scr_as_check"))} ${esc(t("scr_as_never"))}</p>` : ""}`;
function draftNote(i: SnIncident): string {
  const d = maHandOver(X, i.id); if (!d) return "";
  return [kindWord(d.kind), ...d.alarms.map(alarmWord), C.clock(d.opened * 1000), whoHas(i), ...(d.last ? [d.last] : [])].join(" · ");
}
/** The plan's steps inside an incident: who, by when, done or skipped with a reason. */
function planPart(i: SnIncident): string {
  const l = P.lines(i.id);
  if (!l.length) return "";
  const line = (x: SpLine): string => `<li class="row"><div><strong>${esc(x.text)}</strong><span class="sub">${esc(roleWord(x.role))} · ${esc(x.done ? (x.done.how === "done" ? t("ntf_done_by", { name: NAME[x.done.by] ?? "" }) : `${t("scr_pl_skipped")} · ${NAME[x.done.by] ?? ""} · ${x.done.reason}`) : t("ppl_sv_cb_due", { time: C.clock(x.due * 1000) }))}</span></div>${x.late && x.done?.how !== "skipped" ? alertTagHtml(t, "overdue") : ""}${x.done || i.closed ? "" : `<div class="acts two"><button class="primary" data-act="stepdone:${x.n}" aria-label="${esc(t("ppl_sv_mark_done"))}: ${esc(x.text)}">${esc(t("ppl_sv_mark_done"))}</button><button class="secondary" data-act="stepskip:${x.n}" aria-label="${esc(t("scr_pl_skip"))}: ${esc(x.text)}">${esc(t("scr_pl_skip"))}</button></div>`}</li>`;
  return `<section class="card" aria-labelledby="c_plan"><h3 id="c_plan">${esc(t("scr_pl_title"))}</h3><ol>${l.map(line).join("")}</ol></section>`;
}
/** The review after closing: the figures from the record, a few words, one action, and a second person's approval. */
function reviewPart(i: SnIncident): string {
  if (!i.closed) return "";
  const r = P.reviews.find((x) => x.incident === i.id), day = (n: number): string => new Date((now() + n * 86400) * 1000).toISOString().slice(0, 10);
  const shownDay = (d: string): string => C.date(Date.parse(`${d}T12:00:00Z`));
  const head = `<h3 id="c_rev">${esc(t("scr_rv_title"))}</h3><p class="sub">${esc(t("scr_rv_rule"))}</p>`;
  if (r) return `<section class="card" aria-labelledby="c_rev">${head}<span class="tag">${esc(t(r.state === "draft" ? "ppl_sv_state_draft" : "ppl_sv_state_approved"))}</span>${problem("review")}<p class="sub">${esc(t("scr_rv_steps", { n: r.figures.steps, late: r.figures.late, skipped: r.figures.skipped }))}</p>
    <div class="row"><div><span class="sub">${esc(t("scr_rv_well"))}</span><strong>${esc(r.well)}</strong></div></div><div class="row"><div><span class="sub">${esc(t("scr_rv_better"))}</span><strong>${esc(r.better)}</strong></div></div>
    ${r.actions.map((a, n) => `<div class="row"><div><strong>${esc(a.text)}</strong><span class="sub">${esc(NAME[a.who] ?? "")} · ${esc(shownDay(a.day))}${a.done ? ` · ${esc(t("ntf_done_by", { name: NAME[a.done.by] ?? "" }))}` : ""}</span></div>${r.state === "approved" && !a.done ? `<button class="secondary" data-act="actdone:${n}">${esc(t("ppl_sv_mark_done"))}</button>` : ""}</div>`).join("")}
    ${r.state === "draft" ? `<div class="acts"><button class="primary" data-act="okreview">${esc(t("ppl_sv_approve"))}</button></div>` : ""}</section>`;
  return `<section class="card" aria-labelledby="c_rev">${head}${maReview(X, i.id) ? writeForMe("draftreview", !!S.well && S.well === S.drafted) : ""}${problem("rvWell")}${box("rvWell", "well", t("scr_rv_well"), t("scr_rv_hint_well"), S.well)}${box("rvBetter", "better", t("scr_rv_better"), t("scr_rv_hint"), S.better)}${box("rvAct", "action", t("kind_action"), t("scr_rv_hint"), S.action)}
    ${choice("rvWho", "actWho", t("scr_pl_who"), [["m1", NAME["m1"]!], ["o1", NAME["o1"]!]], S.actWho)}${choice("rvDay", "actDays", t("scr_rv_day"), ["7", "14", "30"].map((n) => [n, shownDay(day(Number(n)))] as const), S.actDays)}
    <div class="acts"><button class="primary" data-act="savereview" data-saves>${esc(t("scr_rv_save"))}</button></div></section>`;
}
const whoHas = (i: SnIncident): string => (i.has ? [t("scr_has", { name: NAME[i.has] ?? "" }), i.to ? t("al_passing", { name: NAME[i.to] ?? "" }) : "", i.again ? t("al_again", { name: NAME[i.has] ?? "" }) : ""].filter(Boolean).join(" · ") : t("scr_nobody"));
const row = (i: SnIncident): string => `<li><button class="jb" data-act="open:${i.id}"><strong>${esc(THING[i.about] ?? "")}</strong><span>${esc(kindWord(i.kind))}</span>${i.closed ? `<span>${esc(outcomeWord(i.closed.outcome))}</span>` : `${level(i)}<span>${esc(whoHas(i))}</span>`}</button></li>`;
function board(): string {
  const waiting = !S.online && LOG.pending().count ? designedState("sync_pending", t, DATA.statePictures, S.dark, null) : "";
  const all = shown(), open = all.filter((i) => !i.closed).sort((a, b) => (a.level === b.level ? a.opened - b.opened : a.level === "urgent" ? -1 : 1)), closed = all.filter((i) => i.closed);
  const col = (id: string, title: string, list: string[]): string => `<section class="col" aria-labelledby="c_${id}"><h3 id="c_${id}">${esc(title)} <span>${list.length}</span></h3>${list.length ? `<ul data-order="fixed" data-why="time_size">${list.join("")}</ul>` : `<p class="sub">${esc(t("ntf_empty_filter"))}</p>`}</section>`;
  const notices = GATE.limited ? [] : X.notices.map((n) => `<li class="row"><div><strong>${esc(THING[n.about] ?? "")}</strong><span class="sub">${esc(alarmWord(n.alarm))} · ${esc(C.clock(n.t * 1000))}</span></div></li>`);
  // which alarms are often not answered at the first call, so a manager can change who is called or what raises them (LIVE ALERTS)
  const slow = GATE.limited ? [] : alertOften(X.incidents.map((i) => ({ kind: i.alarms[0]!.alarm, calls: i.steps.filter((x) => x.what === "told" && !i.steps.slice(0, i.steps.indexOf(x)).some((y) => y.what === "has_it")).length })));
  const often = slow.length ? `<section class="card" aria-labelledby="c_often"><h3 id="c_often">${esc(t("al_often"))}</h3>${slow.map((x) => `<div class="row"><div><strong>${esc(alarmWord(x.kind))}</strong></div><span class="tag">${esc(`${new Intl.NumberFormat(C.locale()).format(x.late)} / ${new Intl.NumberFormat(C.locale()).format(x.came)}`)}</span></div>`).join("")}</section>` : "";
  return `${tabs()}${waiting}<h2>${esc(t("scr_board"))}</h2><p class="sub">${esc(t("scr_rule"))}</p>
    <div class="cols">${col("o", t("ppl_sv_state_open"), open.map(row))}${col("c", t("ppl_sv_state_closed"), closed.map(row))}${col("n", t("scr_notices"), notices)}</div>${often}`;
}
function detail(i: SnIncident): string {
  const rv = X.review(i.id), mine = i.has === me(), others = PEOPLE.filter((p) => p.id !== me() && (GUARDING.incidents.manage as readonly string[]).includes(p.role));
  const acts = i.closed ? "" : `${i.has ? "" : `<div class="acts"><button class="primary" data-act="has">${esc(t("scr_i_have"))}</button></div>`}${i.to === me() ? `<div class="acts"><button class="primary" data-act="accept">${esc(t("al_accept_act"))}</button></div>` : mine && i.again ? `<div class="acts"><button class="primary" data-act="has">${esc(t("al_still_act"))}</button></div>` : ""}
    <label class="field" for="incNote"><span>${esc(t("scr_note"))}</span><input id="incNote" data-field="note" value="${esc(S.typed)}" placeholder="${esc(t("scr_note_hint"))}" autocomplete="off"></label>
    ${writeForMe("draftnote", !!S.typed && S.typed === S.drafted)}
    <div class="acts"><button class="secondary" data-act="note" data-saves>${esc(t("scr_add_note"))}</button>${mine ? others.map((p) => `<button class="secondary" data-act="hand:${p.id}" data-saves>${esc(t("scr_hand_to", { name: NAME[p.id] ?? "" }))}</button>`).join("") : ""}</div>
    <section class="card" aria-labelledby="c_close"><h3 id="c_close">${esc(t("scr_close"))}</h3><div class="acts" role="group" aria-labelledby="c_close">${GUARDING.incidents.outcomes.map((o) => `<button class="secondary" data-act="close:${o}" data-saves>${esc(outcomeWord(o))}</button>`).join("")}</div></section>`;
  const review = rv ? [rv.told_s !== null ? t("scr_rv_told", { n: rv.told_s }) : "", rv.had_s !== null ? t("scr_rv_had", { n: rv.had_s }) : "", rv.closed_s !== null ? t("scr_rv_closed", { n: rv.closed_s }) : ""].filter(Boolean).map((x) => `<p class="sub">${esc(x)}</p>`).join("") : "";
  const log = `<section class="card" aria-labelledby="c_log"><h3 id="c_log">${esc(t("ppl_qu_history"))}</h3>${review}${[...i.steps].reverse().map((s) => `<div class="row"><div><strong>${esc(stepWord(s, i))}</strong><span class="sub">${esc(C.clock(s.t * 1000))}${NAME[s.by] && s.what !== "has_it" ? ` · ${esc(NAME[s.by] ?? "")}` : ""}</span></div></div>`).join("")}</section>`;
  return `${backLink()}<h2>${esc(THING[i.about] ?? "")}</h2><p>${esc(kindWord(i.kind))}</p><p>${i.closed ? `<span class="tag">${esc(outcomeWord(i.closed.outcome))}</span>` : `${level(i)} <span class="tag">${esc(whoHas(i))}</span>`}</p>
    ${i.kind === "sos" && i.person_safe ? noticeHtml(t, { level: "success", text: t("scr_safe") }) : ""}${sosPart(i)}${problem("incNote")}${planPart(i)}${acts}${reviewPart(i)}${log}`;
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
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH[S.view], step: S.view === "board" ? undefined : S.view } : null),
    state: S, keys: ["view", "open", "kind"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function back(): void { S.msg = ""; S.how = ""; S.typed = ""; if (TRAIL?.canBack()) TRAIL.back(); else { S.view = S.view === "write" ? "plans" : "board"; S.open = ""; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-sentry")}</span><strong>${esc(t("scr_board"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures); const i = inc();
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${S.view === "incident" && i ? detail(i) : S.view === "safe" ? safeView() : S.view === "plans" ? plansView() : S.view === "warnings" ? warningsView() : S.view === "teams" ? teamsView() : S.view === "map" ? mapView() : S.view === "say" ? sayView() : S.view === "duty" ? dutyView() : S.view === "write" && !GATE.limited ? writeView() : board()}</div>${DSH.overlay()}`; const slot = el.querySelector<HTMLElement>("[data-map]"); if (slot) MAP.show(slot, onMap()); }
  $("#mark").innerHTML = DATA.brand.body;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function act(a: string): void {
  if (GATE.act(a)) return;
  const [k = "", v = ""] = a.split(":"); const i = inc();
  if (k === "view") { S.view = v === "safe" || v === "plans" || v === "warnings" || v === "teams" || v === "map" || v === "say" || v === "duty" ? v : "board"; S.open = ""; S.msg = ""; S.typed = ""; }
  else if (k === "open") { const ok = shown().some((y) => y.id === v); S.open = ok ? v : ""; S.view = ok ? "incident" : "board"; S.typed = ""; S.msg = ""; S.well = ""; S.better = ""; S.action = ""; }
  else if (k === "back") { back(); return; }
  else if (i && !GATE.limited && (k === "has" || k === "accept" || k === "note" || k === "hand" || k === "close")) {
    const o = GUARDING.incidents.outcomes.find((y) => y === v);
    const r = k === "has" ? X.hasIt(i.id, me()) : k === "accept" ? X.accept(i.id, me()) : k === "note" ? X.note(i.id, me(), S.typed) : k === "hand" ? X.handOver(i.id, me(), v, S.typed) : o ? X.close(i.id, me(), o, S.typed) : { ok: false };
    S.msg = ""; S.how = ""; S.at = "incNote";
    if (r.ok) { if (k !== "has" && k !== "accept") S.typed = ""; }
    else if (r.why === "note_missing" || r.why === "reason_missing") { S.msg = t("scr_need_text"); S.how = t("scr_need_how"); }
    else if (r.why === "person_not_safe") { S.msg = t("scr_not_safe"); S.how = t("fd_ask_manager"); }
    else if (r.why === "steps_open") { S.msg = t("scr_pl_open"); S.how = t("scr_pl_open_how"); }
  } else if (!GATE.limited && k === "sy") { S.msg = ""; S.how = ""; SAY.act(a.slice(3)); }
  else if (!GATE.limited) more(k, v, a, i);
  draw();
}
/** Response plans, safe checks and reviews. */
function more(k: string, v: string, a: string, i: SnIncident | undefined): void {
  const no = (at: string, text: string, how: string): void => { S.at = at; S.msg = t(text); S.how = t(how); };
  S.msg = ""; S.how = "";
  if (k === "draftnote" && i) { S.typed = S.drafted = draftNote(i); }
  else if (k === "draftreview" && i) {
    const r = maReview(X, i.id); if (!r) return;
    S.well = S.drafted = r.quick ? [t("scr_rv_told", { n: r.told_s }), t("scr_rv_had", { n: r.had_s! })].join(" · ") : t("scr_rv_told", { n: r.told_s });
    if (!r.quick && r.had_s !== null) S.better = t("scr_rv_had", { n: r.had_s });
  }
  else if (k === "asksafe") { P.askSafe(v, me(), PLACES[v] ?? []); S.view = "safe"; }
  else if (k === "spoke") P.spoke(v, me(), a.split(":")[2] ?? "", "safe");
  else if (k === "tefine" || k === "teback" || k === "teend") { const who = a.split(":")[2] ?? "";
    const r = k === "teend" ? O.end(v, me(), S.teHow) : O.spoke(v, me(), who, k === "tefine" ? "fine" : "back", S.teHow);
    if (r.ok) S.teHow = ""; else if (r.why === "reason_missing") no(`how_${v}`, "scr_need_text", "scr_need_how"); else no(`how_${v}`, "scr_te_help", "scr_te_help_how"); }
  else if (k === "teplan") { const r = O.plan(me(), { kind: S.teCarry === "ballots" ? "vote" : "other", carry: S.teCarry as OtCarry, place: S.tePlace, people: [S.teFirst, S.teSecond].filter(Boolean), every_s: Number(S.teEvery) * 60, back_by: now() + Number(S.teHours) * 3600 });
    if (r.ok) S.tePlace = ""; else if (r.why === "two_people") no("tePlace", "scr_te_two", "scr_te_two_how"); else if (r.why === "every") no("tePlace", "scr_te_often", "scr_te_often_how"); else if (r.why === "already_out") no("tePlace", "scr_te_busy", "scr_te_two_how"); else no("tePlace", "scr_te_noplace", "scr_need_how"); }
  else if (k === "endsafe") P.end(v, me());
  else if (k === "okplan") { if (P.approve(v, me()).why === "own_work") no(v, "scr_pl_own", "scr_pl_own_how"); else P.follow(); }
  else if (k === "newplan") { S.kind = v as SnKind; S.steps = (P.plans.find((p) => p.kind === v && p.state === "approved")?.steps ?? []).map((s) => ({ ...s })); S.stepText = ""; S.view = "write"; }
  else if (k === "rmstep") S.steps = S.steps.filter((_, n) => n !== Number(v));
  else if (k === "must") S.stepMust = !S.stepMust;
  else if (k === "addstep") { const m = Number(S.stepMin.trim());
    if (!S.stepText.trim() || !Number.isInteger(m) || m < 1 || m * 60 > GUARDING.playbooks.within_s_range[1]) no("stText", "scr_pl_missing", "scr_pl_missing_how");
    else { S.steps = [...S.steps, { text: S.stepText.trim(), role: S.stepWho, within_s: m * 60, must: S.stepMust }]; S.stepText = ""; S.stepMust = true; } }
  else if (k === "saveplan") { if (P.write(S.kind, me(), S.steps).ok) { S.steps = []; S.view = "plans"; } }
  else if (i && k === "stepdone") P.done(i.id, Number(v), me());
  else if (i && k === "stepskip") { if (P.skip(i.id, Number(v), me(), S.typed).why === "reason_missing") no("incNote", "scr_need_text", "scr_need_how"); else S.typed = ""; }
  else if (i && k === "savereview") { const day = new Date((now() + Number(S.actDays) * 86400) * 1000).toISOString().slice(0, 10);
    if (P.draftReview(i.id, me(), S.well, S.better, S.action.trim() ? [{ text: S.action, who: S.actWho, day }] : []).why) no("rvWell", "scr_rv_need", "scr_rv_need_how"); }
  else if (i && k === "okreview") { if (P.approveReview(i.id, me()).why === "own_work") no("review", "scr_pl_own", "scr_pl_own_how"); }
  else if (i && k === "actdone") P.actionDone(i.id, Number(v), me());
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "board", "often_late", "urgent", "has_it", "quiet", "pass_on", "sos", "sos_safe", "sos_quiet", "sos_late", "warnings", "no_warnings", "map", "no_note", "closed", "steps_open", "safe_check", "say", "say_later", "duty", "teams_out", "team_alone", "plans", "write_plan", "own_plan", "review"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); S.view = "board"; S.open = ""; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); S.msg = ""; S.how = ""; S.typed = ""; S.open = ""; S.view = k === "board" || k === "often_late" ? "board" : k === "safe_check" ? "safe" : k === "teams_out" || k === "team_alone" ? "teams" : k === "plans" || k === "own_plan" ? "plans" : k === "write_plan" ? "write" : k === "warnings" || k === "no_warnings" ? "warnings" : k === "map" ? "map" : k === "say" || k === "say_later" ? "say" : k === "duty" ? "duty" : "incident";
      const [theft, van, sos, old] = X.incidents.map((x) => x.id);
      if (k === "often_late") for (const n of [3, 2, 1]) { ago = n * 5000; const id = X.raise({ id: `o${n}`, about: "u3", alarm: "door_opened", level: "warning", t: now() }).id!; ago -= GUARDING.incidents.warning_step_s; X.tick(); X.hasIt(id, "o1"); X.close(id, "o1", "resolved", t("scr_note_hint")); ago = 0; }
      if (k === "urgent" || k === "no_note") S.open = theft!;
      if (k === "has_it") S.open = van!;
      if (k === "quiet" || k === "pass_on") {
        const from = X.incident(X.incidents.find((y) => y.about === "u1")!.id)!, other = me() === "m1" ? "o1" : "m1"; S.open = from.id;
        if (k === "quiet") { from.opened -= 760; for (const y of from.steps) y.t -= 760; ago = 700; X.hasIt(from.id, me()); ago = 0; X.tick(); } else { X.hasIt(from.id, other); X.handOver(from.id, other, me(), t("scr_note_hint")); }
      }
      if (k === "sos" || k === "sos_safe") S.open = sos!;
      if (k === "sos_safe") X.safe(sos!, "d1");
      if (k === "sos_quiet") { Q.press({ source: "phone", from: "d1", t: now() - 60, way: "text", quiet: true }); Q.safe("d1", "duress"); S.open = sos!; }
      if (k === "sos_late") { X = new LiveSentry(PEOPLE, now); X.chain = ["m1", "o1"]; P = new LiveSentryPlans(X); Q = new LiveSos(X); O = new LiveTeams(X); Q.press({ source: "basic_phone", from: "d1", t: now() - 2400, way: "text" }); S.open = X.incidents[0]!.id; }
      if (k === "no_warnings") feed(true);
      if (k === "no_note") { S.at = "incNote"; S.msg = t("scr_need_text"); S.how = t("scr_need_how"); }
      if (k === "closed" || k === "review") S.open = old!;
      if (k === "steps_open") { S.open = theft!; S.at = "incNote"; S.msg = t("scr_pl_open"); S.how = t("scr_pl_open_how"); }
      if (k === "own_plan") { S.at = P.plans.find((p) => p.state === "draft")!.id; S.msg = t("scr_pl_own"); S.how = t("scr_pl_own_how"); }
      if (k === "say_later") { SAYF["use"] = "own"; SAYF["when"] = "week"; }
      if (k === "teams_out") seedTeams();
      if (k === "team_alone") { S.teSecond = ""; S.tePlace = t("scr_te_eg"); more("teplan", "", "teplan", undefined); }
      if (k === "write_plan") more("newplan", "theft", "newplan:theft", undefined);
      if (k === "review") P.draftReview(old!, "o1", t("scr_rv_hint_well"), t("scr_rv_hint"), [{ text: t("scr_rv_hint"), who: "m1", day: new Date((now() + 14 * 86400) * 1000).toISOString().slice(0, 10) }]);
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const f = el.dataset["field"], v = plain(el.value).slice(0, 200);
    if (f?.startsWith("sy:")) { SAYF[f.slice(3)] = plain(el.value).slice(0, 400); if (el.tagName === "SELECT") draw(); return; }
    if (f === "note") S.typed = v; else if (f === "stepText" || f === "stepMin" || f === "well" || f === "better" || f === "action" || f === "stepWho" || f === "actWho" || f === "actDays" || f === "tePlace" || f === "teCarry" || f === "teFirst" || f === "teSecond" || f === "teEvery" || f === "teHours" || f === "teHow") S[f] = v; });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); const typing = !!document.activeElement?.getAttribute("data-field"); if (GATE.tick() || (!typing && X.tick() + P.follow() + P.tick() + O.tick() + Y.tick() > 0)) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
