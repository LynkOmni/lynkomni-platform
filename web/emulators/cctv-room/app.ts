/** LynkCCTV control room (build section 9; CCTV UPDATE, master blueprint section 89, emulator cctv.control_room; LIVE ALERTS). Every site
 *  of the business on one screen: what needs somebody now, who is called and who is on the way; the cameras, live and earlier; moving a
 *  camera; finding a moment by what was seen; keeping it as evidence that shows if it was changed; and how the site is doing. The real
 *  engines are ts/src/camlive.ts LiveCameras, camalarmlive.ts LiveCameraAlarms, camwatchlive.ts LiveCameraWatch and camanswer.ts
 *  LiveCameraAnswers; every picture is drawn by ts/src/camview.ts. The pictures are drawings, never photos of anybody. Sample data only. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { AlertBell, alertListHtml, alertNoteHtml, alertRead, alertRing, type AlertCard } from "../../../ts/src/alertcard.js";
import { alertOrder, type AlertDo } from "../../../ts/src/alerts.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { feelFor } from "../../../ts/src/notify.js";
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
import { LiveCameras, type CmRes } from "../../../ts/src/camlive.js";
import { LiveCameraAlarms, type CaAlarm, type CaSeen } from "../../../ts/src/camalarmlive.js";
import { LiveCameraWatch, type CwSeen } from "../../../ts/src/camwatchlive.js";
import { LiveCameraAnswers, cnWord, type CnOutcome } from "../../../ts/src/camanswer.js";
import { camDayHtml, camGridHtml, camPictureHtml, cvAlarm, cvBad, cvWhat, type CvLook, type CvPicture, type CvScene } from "../../../ts/src/camview.js";
import { CCTV_RULES } from "../../../ts/src/cctv.generated.js";
import { sha256, shaHex, shaUtf8 } from "../../../ts/src/sha256.js";

declare const DATA: Build & { brand: { body: string } };
const ROOM_TABS = ["now", "cameras", "find", "proof", "site"] as const, TAB_WORD = { now: "ga_r_now", cameras: "cv_cameras", find: "cv_find", proof: "cv_proof", site: "cv_site" } as const;
type View = (typeof ROOM_TABS)[number] | "camera";
const S: PanelState & { view: View; camera: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "now", camera: "", ticks: 0 };
/** What the person chose or typed. at: 0 is live, else the moment shown. */
const F = { at: 0, reason: "", viewer: "", words: "", plate: "", why: "", ask: "", msg: "", how: "", where: "", done: "", site: "", kind: "vehicle" as CaSeen, colour: "", days: "1", from: "", link: "", next: "", moved: "" };
/** The box open on an alert's card: what it was, what was done, or who it goes to. */
let OPEN: { id: string; what: "outcome" | "done" | "pass"; text: string; missing: boolean; outcome?: CnOutcome } | null = null;
let FOUND: CwSeen[] | null = null;
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so every look and every answer is theirs. 8642 is the
 *  sample duress PIN: the screen looks the same but shows no cameras, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "m1", name: "Eric", role: "manager", pin: "2580", duress: "8642" },
  { person: "g1", name: "Paul", role: "guard", pin: "1357" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "cctv-room", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engines, with a sample shop and a sample warehouse
const NAME: Record<string, string> = { g1: "Paul", m1: "Eric", o1: "Grace", c1: "Ama" };
const PEOPLE = [...STAFF.staff.map((p) => ({ id: p.person, role: p.role as string })), { id: "c1", role: "cashier" }], H = 3600, SITES = ["Corner Shop", "Warehouse"] as const;
let SHIFT = 0;                                                     // the sample's day began earlier
const now = (): number => Math.floor(Date.now() / 1000) + SHIFT;
const me = (): string => GATE.me()?.person ?? "";
let CAMS = new LiveCameras(PEOPLE, "sample", now, "Max"), A = new LiveCameraAlarms(CAMS), Q = new LiveCameraWatch(A, "sample"), N = new LiveCameraAnswers(A);
const SCENE: Record<string, CvScene> = {}, CAM: Record<string, string> = {};
const PATH = "/cctv/control", num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n), clock = (s: number): string => C.clock(s * 1000), when = (s: number): string => `${C.date(s * 1000)} · ${clock(s)}`;
const L: CvLook = { t, esc, icon: (id) => icon(id), clock };
function clear(): void { for (const k of ["reason", "viewer", "words", "plate", "why", "ask", "msg", "how", "where", "from", "link", "next", "moved"] as const) F[k] = ""; OPEN = null; }
function seed(): void {
  SHIFT = 0; CAMS = new LiveCameras(PEOPLE, "sample", now, "Max"); A = new LiveCameraAlarms(CAMS); Q = new LiveCameraWatch(A, "sample"); N = new LiveCameraAnswers(A); clear(); FOUND = null; F.at = 0; F.done = ""; F.colour = ""; F.kind = "vehicle"; F.days = "1";
  const base = now(); SHIFT = -20 * H;
  for (const [i, name] of SITES.entries()) {
    const s = CAMS.addSite({ name, keep_days: 30 }, "o1").id!; if (!i) F.site = s; A.answers[s] = ["g1", "m1", "o1"]; const r = CAMS.addRecorder({ site: s, disk: 4_000_000_000_000, room: 16 }, "o1").id!; CAMS.recorders.at(-1)!.used = i ? 1_100_000_000_000 : 3_000_000_000_000;
    for (const [key, word, scene, ptz] of (i ? [["dock", "cv_s_gate", "gate", false], ["hall2", "cv_s_hall", "hall", false]] : [["door", "cv_s_door", "hall", false], ["floor", "cv_s_floor", "shop", false], ["till", "cv_s_till", "till", false], ["yard", "cv_s_yard", "yard", true], ["cars", "cv_s_parking", "parking", false]]) as [string, string, CvScene, boolean][]) { const c = CAMS.addCamera({ site: s, name: word, place: "public", kbps: 2000, share_bp: 4000, ptz, recorder: r }, "o1").id!; CAM[key] = c; SCENE[c] = scene; }
    CAMS.setMode(s, i ? "away" : "closed", "o1");
  }
  for (const who of ["g1", "m1"]) CAMS.give({ who, live: true, recorded: true, export: who === "m1" }, "o1");
  CAMS.mask(CAM["yard"]!, [[7800, 1200], [9900, 1200], [9900, 5200], [7800, 5200]], "o1");
  A.addZone({ camera: CAM["yard"]!, kind: "intrusion", points: [[500, 4000], [9500, 4000], [9500, 9900], [500, 9900]] }, "o1");
  SHIFT = 0; for (const r of CAMS.recorders) CAMS.beat(r.id); for (const c of CAMS.cameras) for (let h = 12; h > 0; h--) if (!(c.id === CAM["yard"] && h === 5)) CAMS.piece({ camera: c.id, start: base - h * H, end: base - (h - 1) * H, bytes: 360_000_000, digest: shaHex(sha256(shaUtf8(`${c.id}:${h}`))) });
  Q.near = [{ a: CAM["cars"]!, b: CAM["yard"]!, least_s: 10, most_s: 600 }, { a: CAM["door"]!, b: CAM["floor"]!, least_s: 1, most_s: 120 }];
  const seen = (cam: string, back: number, kind: CaSeen, colour: string | null, at: [number, number], plate?: string): void => { Q.add({ id: `s${Q.seen.length + 1}`, camera: CAM[cam]!, from: base - back, to: base - back + 25, kind, colour, at, ...(plate ? { plate } : {}) }); };
  Q.lookOut({ plate: "LK 317 B", note: t("cv_plate_hint"), until: base + 30 * 24 * H }, "o1"); Q.plates[0]!.from = base - 20 * H;
  seen("cars", 7 * H, "vehicle", "red", [4200, 8200], "LK 204 A"); seen("yard", 7 * H - 180, "vehicle", "red", [3000, 8600]); seen("cars", 3 * H, "vehicle", "white", [6800, 8000], "LK 317 B"); seen("door", 4 * H, "person", null, [5200, 8800]); seen("floor", 4 * H - 40, "person", null, [4800, 8900]); seen("yard", 2 * H, "animal", null, [6100, 9000]);
  SHIFT = -26 * H; CAMS.ask({ site: F.site, kind: "see", cameras: [CAM["door"]!], start: base - 4 * H, end: base - 3 * H }); SHIFT = -150; A.sight({ id: "v1", camera: CAM["yard"]!, t: now(), track: "a", kind: "person", at: [5200, 8900], sure: 90 }); SHIFT = -40 * 60; A.camera(CAM["cars"]!, "offline"); SHIFT = 0;
}
const siteName = (id: string): string => CAMS.site(id)?.name ?? "", camName = (id: string): string => t(CAMS.camera(id)?.name ?? "");
const boss = (): boolean => GATE.role() === "manager" || GATE.role() === "owner";
/** What a camera shows at a moment: its own picture, what was seen then, and the areas nobody may see. */
function picture(id: string, at = 0, stamp = ""): CvPicture {
  const c = CAMS.camera(id)!, T = at || now(), al = A.alarms.some((a) => a.camera === id && !a.done && a.level === "check") && !at, was = Q.seen.filter((s) => s.camera === id && at && s.from <= at && at <= s.to);
  const gone = !!at && CAMS.missing(id, at - 5, at + 5).length > 0 && at < now() - 60;
  return { id, name: camName(id), scene: SCENE[id]!, state: at ? "ok" : c.at.state, novideo: gone, since: at ? at : c.at.t, at: T, live: !at, masks: c.masks, seen: at ? was.map((s) => ({ kind: s.kind, at: s.at })) : al ? [{ kind: "person", at: [5200, 8900] }] : [], ...(stamp ? { stamp } : {}) };
}

// ---- the live alerts
const card = (a: CaAlarm): AlertCard => ({ id: a.id, word: cnWord(a), text: `${siteName(a.site)}${a.camera ? `, ${camName(a.camera)}` : ""}: ${cvAlarm(L, a.kind)}`, st: N.state(a.id)!, minutes: Math.floor((now() - a.t) / 60), me: me(), name: (id) => NAME[id] ?? "", num, answer: true, manages: boss(), people: STAFF.staff.map((p) => ({ id: p.person, name: p.name })),
  open: OPEN?.id === a.id && OPEN.what !== "outcome" ? { what: OPEN.what, text: OPEN.text, missing: OPEN.missing } : null, when: clock, more: a.times > 1 ? [t("cv_times", { n: num(a.times) })] : [], extra: S.view === "camera" || !a.camera || OPEN?.id === a.id ? [] : [{ label: t("cv_see"), act: `alarm:${a.id}` }] });
function alertsHtml(list: readonly CaAlarm[]): string {
  const ask = OPEN?.what === "outcome" && list.some((a) => a.id === OPEN!.id) ? `<div class="card" role="group" aria-labelledby="cOut"><p id="cOut"><strong>${esc(t("cv_what"))}</strong></p><div class="acts">${CCTV_RULES.alarm.outcomes.map((o) => btn(`was:${o}`, o === "real" ? "cv_was_real" : o === "false" ? "cv_was_false" : "cv_was_test")).join("")}${btn("al:shut:x", "back")}</div></div>` : "";
  return alertListHtml(t, alertOrder(list.map((a) => ({ ...a, about: a.camera ?? a.site, word: cnWord(a), opened: a.t }))).map((x) => card(A.alarms.find((a) => a.id === x.id)!)), num) + ask;
}
const BELL = new AlertBell();
function ring(): void { if (!GATE.open || GATE.limited) return; const s = BELL.due(N.open(null).map((a) => ({ id: a.id, word: cnWord(a), st: N.state(a.id)! }))); if (s) alertRing(feelFor(s, { quiet: false, silent: false, lowData: false }).tones, EMULATOR_REGISTER.sounds.volume_gain[KIT.now().volume] ?? 0.06); }
// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [...ROOM_TABS.map((v): Entry => ({ id: v, kind: "action", title: t(TAB_WORD[v]), act: `view:${v}` })), ...(GATE.limited ? [] : CAMS.cameras.map((c): Entry => ({ id: c.id, kind: "action", title: `${camName(c.id)} · ${siteName(c.site)}`, act: `camera:${c.id}` })))],
  account: () => sampleAccount(t, GATE.role() || "guard", ["guard", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
const btn = (a: string, word: string, main = false, off = false): string => `<button class="${main ? "primary" : "secondary"}" data-act="${a}"${off ? " disabled" : ""}>${esc(t(word))}</button>`;
const field = (id: string, key: string, word: string, hint: string, value: string, mode = ""): string => `<label class="field" for="${id}"><span>${esc(t(word))}</span><input id="${id}" data-field="${key}" value="${esc(value)}" placeholder="${esc(hint)}" autocomplete="off"${mode ? ` inputmode="${mode}"` : ""}></label>`;
const error = (where: string, id: string): string => (F.msg && F.where === where ? noticeHtml(t, { level: "error", text: F.msg, field: id, how: F.how }) : "");
const facts = (...l: string[]): string => l.filter(Boolean).map((x) => `<bdi>${esc(x)}</bdi>`).join(" · ");
const tabsHtml = (): string => `<div class="tabs" role="tablist" data-order="fixed" data-why="most_used">${ROOM_TABS.map((v) => `<button type="button" role="tab" aria-selected="${S.view === v}" data-act="view:${v}">${esc(t(TAB_WORD[v]))}</button>`).join("")}</div>`;
const choose = (id: string, key: string, word: string, value: string, opts: readonly (readonly [string, string])[], order = 'data-order="alpha"'): string => `<label class="field" for="${id}"><span>${esc(t(word))}</span><select id="${id}" data-pick="${key}" ${order}>${opts.map(([v, w]) => `<option value="${esc(v)}"${v === value ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></label>`;
const sitePick = (): string => (CAMS.sites.length > 1 ? choose("cSite", "site", "cv_which", F.site, CAMS.sites.map((s) => [s.id, s.name] as const)) : "");
const MODE = { open: "cv_open", closed: "cv_closed", away: "cv_away" } as const;
/** Everybody out: asked once more, because every wall shows it at once. */
function outHtml(): string {
  const at = A.evacuating[F.site]; if (at) return `${alertNoteHtml(t, { word: "urgent", text: t("cv_out_on", { time: clock(at.t) }) })}${boss() ? `<div class="acts">${btn("clear", "cv_out_end", true)}</div>` : `<p>${esc(t("fd_ask_manager"))}</p>`}`;
  return F.ask === "out" ? `<div class="card" role="alertdialog" aria-labelledby="cAll"><p id="cAll"><strong>${esc(t("cv_out_sure", { site: siteName(F.site) }))}</strong></p><div class="acts">${btn("out", "cv_out_yes", true)}${btn("ask:", "cancel")}</div></div>` : `<button class="secondary urgent" data-act="ask:out">${icon("ui-warning")}${esc(t("cv_out"))}</button>`;
}
function nowView(): string {
  const list = N.open(null);
  return `<h2>${esc(t("ga_r_now"))}</h2>${list.length ? alertsHtml(list) : `<p class="sub">${esc(t("ga_r_calm"))}</p>`}
    <section class="card" aria-labelledby="c_s"><h3 id="c_s">${esc(t("cv_sites"))}</h3>${CAMS.sites.map((s) => { const bad = CAMS.problems(s.id); return `<div class="row"><div><strong>${esc(s.name)}</strong><span class="sub">${facts(t(MODE[CAMS.mode(s.id)]), t("cv_score", { n: num(CAMS.score(s.id)) }))}</span>${bad.map((b) => `<span class="sub">${facts(camName(b.camera), cvBad(L, CAMS.camera(b.camera)!.at.state, CAMS.camera(b.camera)!.at.t))}</span>`).join("")}</div>${btn(`site:${s.id}`, "cv_show_site")}</div>`; }).join("")}</section>`;
}
const camerasView = (): string => `<h2>${esc(t("cv_cameras"))}</h2>${sitePick()}${camGridHtml(L, CAMS.cameras.filter((c) => c.site === F.site).map((c) => picture(c.id)), (id) => `camera:${id}`)}`;
function cameraView(): string {
  const c = CAMS.camera(S.camera)!, list = N.open(null).filter((a) => a.camera === c.id), T = now(), from = T - 12 * H, at = F.at || T, mine = Q.moving[c.id], other = mine && mine.who !== me() && T - mine.t < CCTV_RULES.ptz.hold_s ? NAME[mine.who] ?? "" : "";
  const move = !c.ptz || F.at ? "" : `<section class="card" aria-labelledby="c_m"><h3 id="c_m">${esc(t("cv_move"))}</h3>${other ? `<p>${esc(t("cv_in_use", { name: other }))}</p>` : ""}<div class="acts" data-order="fixed" data-why="most_used">${(["left", "right", "up", "down", "near", "far"] as const).map((d) => btn(`move:${d}`, MOVE[d])).join("")}</div>${F.moved ? `<p role="status">${esc(t("cv_m"))}</p>` : ""}</section>`;
  const keep = !boss() ? "" : F.ask === "keep" ? `${error("reason", "cReason")}${field("cReason", "reason", "cv_keep_why", t("cv_keep_hint"), F.reason)}<div class="acts">${btn("keep", "cv_keep", true)}${btn("ask:", "cancel")}</div>` : `<div class="acts">${btn("ask:keep", "cv_keep")}</div>`;
  return `${backLink()}<h2>${esc(camName(c.id))}</h2><p class="sub">${esc(siteName(c.site))}</p>${alertsHtml(list)}<figure class="cv-big">${camPictureHtml(L, picture(c.id, F.at, `${NAME[me()] ?? ""} · ${clock(T)}`))}</figure>
    <section class="card" aria-labelledby="c_e"><h3 id="c_e">${esc(t("cv_earlier"))}</h3>${camDayHtml(L, { from, until: T, now: T, at, gaps: CAMS.missing(c.id, from, T - 120), alarms: A.alarms.filter((a) => a.camera === c.id).map((a) => a.t), id: "cAt" })}<div class="acts">${F.at ? btn("live", "cv_go_live", true) : ""}</div></section>${move}<section class="card" aria-labelledby="c_k"><h3 id="c_k">${esc(t("cv_keep_title"))}</h3><p class="sub">${esc(t("cv_keep_how"))}</p>${keep || `<p class="sub">${esc(t("fd_ask_manager"))}</p>`}</section>`;
}
const MOVE = { left: "cv_left", right: "cv_right", up: "cv_up", down: "cv_down", near: "cv_near", far: "cv_far" } as const;
const COLOUR = { black: "cv_c_black", blue: "cv_c_blue", green: "cv_c_green", grey: "cv_c_grey", red: "cv_c_red", white: "cv_c_white", yellow: "cv_c_yellow" } as const;
const found = (s: CwSeen, extra = ""): string => `<div class="cv-hit"><button type="button" class="cv-tile" data-act="show:${s.id}">${camPictureHtml(L, picture(s.camera, s.from + 5))}</button><div><strong>${esc(cvWhat(L, s.kind))}</strong><span class="sub">${facts(camName(s.camera), when(s.from), s.colour ? t(COLOUR[s.colour as keyof typeof COLOUR]) : "")}</span>${extra}${btn(`next:${s.id}`, "cv_next")}</div></div>`;
function findView(): string {
  const open = Q.matches.filter((m) => m.state === "check"), more = F.next ? Q.next(F.next, me()) : [], first = Q.seen.find((s) => s.id === F.next);
  return `<h2>${esc(t("cv_find"))}</h2>${open.map((m) => { const p = Q.plates.find((x) => x.id === m.list)!, s = Q.seen.find((x) => x.camera === m.camera && x.from === m.t)!; return `${alertNoteHtml(t, { word: "please_check", text: t("cv_match", { why: p.note }), how: `${camName(m.camera)} · ${when(m.t)}` })}<div class="card">${s ? `<figure class="cv-mid">${camPictureHtml(L, picture(s.camera, s.from + 5))}</figure>` : ""}<div class="acts">${btn(`match:yes:${m.id}`, "cv_match_yes")}${btn(`match:no:${m.id}`, "cv_match_no")}</div></div>`; }).join("")}
    <section class="card" aria-labelledby="c_f"><h3 id="c_f">${esc(t("cv_what_seen"))}</h3><div class="two">${choose("cKind", "kind", "cv_kind", F.kind, CCTV_RULES.seen_kinds.map((k) => [k, cvWhat(L, k)] as const))}${choose("cCol", "colour", "cv_colour", F.colour, [["", t("cv_any")], ...Object.entries(COLOUR).map(([k, w]) => [k, t(w)] as const)])}${choose("cDays", "days", "cv_when", F.days, [["1", t("cv_day1")], ["7", t("cv_day7")], ["30", t("cv_day30")]], 'data-order="fixed" data-why="time_size"')}</div><div class="acts">${btn("find", "cv_find", true)}</div><p class="sub">${esc(t("cv_find_how"))}</p></section>
    ${first ? `<section class="card" aria-labelledby="c_n"><h3 id="c_n">${esc(t("cv_next_title"))}</h3>${more.length ? `<p class="sub">${esc(t("cv_next_how"))}</p>${more.map((x) => found(Q.seen.find((s) => s.id === x.id)!)).join("")}` : `<p class="sub">${esc(t("cv_nothing"))}</p>`}</section>` : ""}
    ${FOUND ? `<section class="card" aria-labelledby="c_r"><h3 id="c_r">${esc(t("cv_found", { n: num(FOUND.length) }))}</h3>${FOUND.length ? FOUND.slice(0, 8).map((s) => found(s)).join("") : `<p class="sub">${esc(t("cv_nothing"))}</p>`}</section>` : ""}
    ${boss() ? `<section class="card" aria-labelledby="c_p"><h3 id="c_p">${esc(t("cv_plate"))}</h3>${error("plate", "cPlate")}<div class="two">${field("cPlate", "plate", "cv_plate_no", "LK 204 A", F.plate)}${field("cWhy", "why", "cv_plate_why", t("cv_plate_hint"), F.why)}</div><div class="acts">${btn("plate", "cv_plate_go")}</div><p class="sub">${esc(t("cv_plate_how"))}</p>${Q.plates.map((p) => `<div class="row"><div><strong>${esc(p.note)}</strong><span class="sub">${esc(t("cv_until", { date: C.date(p.until * 1000) }))}</span></div></div>`).join("")}</section>` : ""}`;
}
function proofView(): string {
  if (!boss()) return `<h2>${esc(t("cv_proof"))}</h2>${noticeHtml(t, { level: "info", text: t("fd_ask_manager") })}`;
  return `<h2>${esc(t("cv_proof"))}</h2><p class="sub">${esc(t("cv_proof_how"))}</p>${F.link ? noticeHtml(t, { level: "success", text: t("cv_link", { link: F.link }) }) : ""}${!CAMS.locks.length ? `<p>${esc(t("cv_no_proof"))}</p>` : ""}${[...CAMS.locks].reverse().map((l) => { const p = CAMS.packs.find((x) => x.reason === l.reason && x.start === l.start), shares = p ? CAMS.shares.filter((s) => s.pack === p.id && !s.stopped && now() < s.until) : [];
    return `<section class="card" aria-labelledby="k_${l.id}"><h3 id="k_${l.id}">${esc(l.reason)}</h3><p class="sub">${facts(l.cameras.map(camName).join(", "), `${when(l.start)} – ${clock(l.end)}`, t("cv_by", { name: NAME[l.by] ?? "" }))}</p><p class="sub">${esc(t("cv_kept_until", { date: C.date(l.until * 1000) }))}</p>
      ${!p ? `${error(`pack:${l.id}`, `k_${l.id}`)}<div class="acts">${btn(`pack:${l.id}`, "cv_pack", true)}</div>` : `<p>${icon("ui-check")} ${esc(t(CAMS.genuine(p) ? "cv_genuine" : "cv_changed"))}</p><p class="sub">${esc(t("cv_blurred_out"))}</p>${p.missing.map((m) => `<p>${esc(t("cv_gap", { from: clock(m.from), to: clock(m.to) }))}</p>`).join("")}${p.hands.map((h) => `<p class="sub">${facts(t("cv_handed", { name: h.to }), when(h.t))}</p>`).join("")}${shares.map((s) => `<div class="row"><div><strong>${esc(s.viewer)}</strong><span class="sub">${esc(t("cv_link_until", { time: when(s.until) }))}</span></div>${btn(`unshare:${s.id}`, "cv_unshare")}</div>`).join("")}
        ${F.ask === p.id ? `${error("viewer", "cViewer")}${field("cViewer", "viewer", "cv_viewer", "Kofi Mensah", F.viewer)}<div class="acts">${btn(`share:${p.id}`, "cv_share", true)}${btn("ask:", "cancel")}</div>` : `<div class="acts">${btn(`ask:${p.id}`, "cv_share")}</div>`}`}</section>`; }).join("")}`;
}
function siteView(): string {
  const s = CAMS.site(F.site)!, mode = CAMS.mode(s.id), T = now(), looks = CAMS.audit(me(), T - 24 * H, T + 1), asks = CAMS.requests.filter((r) => r.site === s.id);
  return `<h2>${esc(s.name)}</h2>${sitePick()}<section class="card" aria-labelledby="c_o"><h3 id="c_o">${esc(t("cv_mode"))}</h3><p class="sub">${esc(t("cv_mode_how"))}</p><div class="acts" role="group" data-order="fixed" data-why="most_used">${(["open", "closed", "away"] as const).map((m) => `<button class="secondary" aria-pressed="${mode === m}" data-act="mode:${m}">${esc(t(MODE[m]))}</button>`).join("")}</div></section>
    <section class="card" aria-labelledby="c_d"><h3 id="c_d">${esc(t("cv_recorder"))}</h3>${CAMS.recorders.filter((r) => r.site === s.id).map((r) => { const f = CAMS.forecast(r.id); return `<p>${facts(t(CAMS.quiet(r.id) ? "cv_rec_quiet" : "cv_rec_ok"), t("cv_disk", { n: num(Math.round((r.used * 100) / r.disk)) }), f.days === null ? "" : t("cv_fits", { n: num(f.days) }))}</p>`; }).join("")}<p class="sub">${esc(t("cv_keeps", { n: num(CAMS.keepDays(s.id)) }))}</p></section>
    ${asks.length ? `<section class="card" aria-labelledby="c_q"><h3 id="c_q">${esc(t("cv_asks"))}</h3>${asks.map((r) => `<div class="row"><div><strong>${esc(t(r.kind === "see" ? "cv_ask_see" : "cv_ask_remove"))}</strong><span class="sub">${facts(r.cameras.map(camName).join(", "), `${when(r.start)} – ${clock(r.end)}`)}</span><span>${esc(r.state === "asked" ? t("cv_answer_by", { date: C.date(r.due * 1000) }) : r.answer)}</span></div>${r.state === "asked" && boss() && F.ask !== r.id ? btn(`ask:${r.id}`, "cv_answer") : ""}</div>${F.ask === r.id ? `${error("words", "cWords")}${field("cWords", "words", "cv_answer_words", t("cv_answer_hint"), F.words)}<div class="acts">${btn("answer:yes", "cv_say_yes", true)}${btn("answer:no", "cv_say_no")}${btn("ask:", "cancel")}</div>` : ""}`).join("")}</section>` : ""}
    ${looks ? `<section class="card" aria-labelledby="c_l"><h3 id="c_l">${esc(t("cv_looks"))}</h3>${looks.filter((x) => x.what === "looked" || x.what === "refused").slice(-6).reverse().map((x) => { const id = (x.ref.split(":")[0] === "find" ? "" : x.ref.split(":")[x.ref.startsWith("follow") ? 1 : 0]) ?? ""; return `<div class="row"><div><strong>${esc(NAME[x.by ?? ""] ?? "")}</strong><span class="sub">${facts(clock(x.t), CAMS.camera(id) ? camName(id) : t("cv_find"), x.what === "refused" ? t("cv_refused") : "")}</span></div></div>`; }).join("") || `<p class="sub">${esc(t("ga_none"))}</p>`}</section>` : ""}<div class="acts">${outHtml()}</div>`;
}

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "cctv.control_room", "Camera control room", { short_side: 768, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** The control room is a computer or a tablet on a stand, with a touch screen or with keys and no touch (catalog/devices.v1.json: the tablet); the panel chooses. */
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
let SHOWN = "";
/** What the live part of the screen says: it is drawn again only when that changes, so nobody loses a box they are typing in. */
const live = (): string => JSON.stringify([N.open(null).map((a) => { const s = N.state(a.id)!; return [a.id, s.state, s.call, s.again, a.times, Math.floor((now() - a.t) / 60)]; }), CAMS.cameras.map((c) => c.at.state), Object.keys(A.evacuating).filter((k) => A.evacuating[k]), Math.floor(now() / 60)]);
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
  if (S.view === "camera" && !CAMS.camera(S.camera)) S.view = "now";
  const done = F.done ? noticeHtml(t, { level: "success", text: F.done }) : "";
  if (S.view === "camera") return `${done}${cameraView()}`;
  return `${tabsHtml()}${done}${S.view === "now" ? nowView() : S.view === "cameras" ? camerasView() : S.view === "find" ? findView() : S.view === "proof" ? proofView() : siteView()}`;
}
const tell = (at: string, word: string, how: string): void => { F.where = at; F.msg = t(word); F.how = t(how); };
/** Why something was not done, said beside the box it is about. */
function no(where: string, r: CmRes): void {
  const w: Record<string, readonly [string, string]> = { reason_missing: ["ga_need_reason", "ga_need_how"], name_missing: ["cv_need_name", "ga_need_how"], plate: ["cv_need_plate", "ga_need_how"], already: ["cv_plate_there", "cv_plate_there_how"], nothing_recorded: ["cv_no_video", "cv_no_video_how"], video_changed: ["cv_changed", "fd_ask_manager"] };
  const [word, how] = w[r.why ?? ""] ?? ["ga_p_not_done", "fd_ask_manager"]; tell(where, word, how);
}
function alertAct(a: string): boolean {
  const r = alertRead(a); if (!r) return false;
  if (r.what === "done") OPEN = { id: r.id, what: "outcome", text: "", missing: false };
  else if (r.what === "pass") OPEN = { id: r.id, what: "pass", text: "", missing: false };
  else if (r.what === "shut") OPEN = null;
  else if (r.what === "save") { const w = N.step(r.id, "done", me(), { text: OPEN?.text ?? "", ...(OPEN?.outcome ? { outcome: OPEN.outcome } : {}) }); if (w === "note_missing") OPEN = { ...OPEN!, missing: true }; else { OPEN = null; if (w) { F.done = ""; tell("alert", "ga_p_not_done", "fd_ask_manager"); } } }
  else if (r.what === "to") { N.step(r.id, "pass", me(), { to: r.to }); OPEN = null; }
  else N.step(r.id, r.what as AlertDo, me());
  return true;
}
/** Opening a camera is a look, and every look is written down, live and earlier alike. */
function look(id: string, at = 0): void { const r = CAMS.look(me(), id, at ? "recorded" : "live"); clear(); if (r.ok) { S.view = "camera"; S.camera = id; F.at = at; F.site = CAMS.camera(id)!.site; } else no("camera", r); }
const linkCode = (): string => shaHex(crypto.getRandomValues(new Uint8Array(32)) as Uint8Array).slice(0, 24);
function act(a: string): void {
  const [k = "", v = "", x = ""] = a.split(":");
  if (GATE.act(a)) { if (!GATE.open) { clear(); FOUND = null; F.done = ""; F.at = 0; S.view = "now"; S.camera = ""; } return; }
  if (k === "back") { back(); return; }
  if (GATE.limited) { if (k === "view" && (ROOM_TABS as readonly string[]).includes(v)) S.view = v as View; draw(); return; }
  F.done = ""; F.msg = ""; F.how = ""; F.where = "";
  if (alertAct(a)) { draw(); return; }
  if (k === "view") { clear(); S.view = v as View; S.camera = ""; F.at = 0; }
  else if (k === "was" && OPEN) OPEN = { ...OPEN, what: "done", outcome: v as CnOutcome };
  else if (k === "camera") look(v);
  else if (k === "alarm") { const al = A.alarms.find((q) => q.id === v); if (al?.camera) { N.step(v, "seen", me()); look(al.camera); } }
  else if (k === "show") { const s = Q.seen.find((q) => q.id === v); if (s) look(s.camera, s.from + 5); }
  else if (k === "live") F.at = 0;
  else if (k === "ask") { const at = F.at; clear(); F.at = at; F.ask = v; }
  else if (k === "move") { const r = Q.move(S.camera, me(), N.open(null).some((q) => q.camera === S.camera)); F.moved = r.ok ? v : ""; }
  else if (k === "keep") { const at = F.at || now(), r = CAMS.lock({ cameras: [S.camera], start: at - 300, end: Math.min(at + 300, now()), days: 90, reason: F.reason }, me()); if (r.ok) { const was = F.at; clear(); F.at = was; F.done = t("cv_kept"); } else no("reason", r); }
  else if (k === "find") { FOUND = Q.find({ kind: F.kind, ...(F.colour ? { colour: F.colour } : {}), from: now() - Number(F.days) * 24 * H, until: now() + 1 }, me()); F.next = ""; }
  else if (k === "next") { F.next = v; FOUND = null; }
  else if (k === "match") Q.settle(x, v === "yes", me());
  else if (k === "plate") { const r = Q.lookOut({ plate: F.plate, note: F.why, until: now() + 30 * 24 * H }, me()); if (r.ok) { clear(); F.done = t("cv_plate_done"); } else no("plate", r); }
  else if (k === "pack") { const l = CAMS.locks.find((q) => q.id === v)!, r = CAMS.pack({ cameras: l.cameras, start: l.start, end: l.end, reason: l.reason }, me()); if (r.ok) F.done = t("cv_packed"); else no(`pack:${v}`, r); }
  else if (k === "share") { const c = linkCode(), r = CAMS.share(v, F.viewer, 72, c, me()); if (r.ok) { clear(); F.link = `share.lynkomni.com/cctv#${c}`; } else no("viewer", r); }
  else if (k === "unshare") CAMS.stopShare(v, me());
  else if (k === "site") { clear(); F.site = v; S.view = "site"; }
  else if (k === "mode") CAMS.setMode(F.site, v as "open" | "closed" | "away", me());
  else if (k === "answer") { const r = CAMS.answer(F.ask, v === "yes", F.words, me()); if (r.ok) clear(); else no("words", r); }
  else if (k === "out") { A.evacuate(F.site, me()); F.ask = ""; }
  else if (k === "clear") A.allClear(F.site, me());
  draw();
}
/** The sample recorders speak by themselves, as real ones do. */
function alive(): boolean { if (S.ticks % 25 === 0) for (const r of CAMS.recorders) if (r.id !== QUIET) CAMS.beat(r.id); ring(); return live() !== SHOWN; }
let QUIET = "";
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", ...ROOM_TABS, "calm", "going", "what_was_it", "done_note", "pass_on", "panic", "silent", "one_camera", "no_picture", "covered", "moving", "in_use", "earlier", "gap", "keep_reason", "kept", "found", "nothing", "next", "plate_empty", "packed", "share_name", "shared", "answer_empty", "answered", "quiet_recorder", "out_ask", "out", "guard_view"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); clear(); draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    if (k === "guard_view") { GATE.lockNow(); GATE.goAfterPin(() => { seed(); S.view = "cameras"; draw(); }); draw(); return; }   // sign in as Paul to see what a guard sees
    GATE.goAfterPin(() => { seed(); QUIET = ""; S.view = "now"; S.camera = ""; const al = A.alarms.find((q) => q.kind === "intrusion")!.id, base = now(), yard = CAM["yard"]!;
      if ((ROOM_TABS as readonly string[]).includes(k)) act(`view:${k}`);
      if (k === "calm") for (const q of A.alarms) { N.step(q.id, "going", me()); N.step(q.id, "done", me(), { text: "ok", outcome: "test" }); }
      if (["going", "what_was_it", "done_note", "pass_on"].includes(k)) act(`al:going:${al}`); if (k === "what_was_it" || k === "done_note") act(`al:done:${al}`); if (k === "done_note") { act("was:false"); act(`al:save:${al}`); } if (k === "pass_on") act(`al:pass:${al}`);
      if (k === "panic") A.panic(F.site, "c1", CAM["till"]!); if (k === "silent") A.duress(F.site, "c1");
      if (["one_camera", "moving", "in_use", "earlier", "gap", "keep_reason", "kept"].includes(k)) act(`camera:${yard}`); if (k === "no_picture") act(`camera:${CAM["cars"]!}`); if (k === "covered") { A.camera(CAM["door"]!, "covered"); act(`camera:${CAM["door"]!}`); }
      if (k === "moving") act("move:left"); if (k === "in_use") Q.moving[yard] = { who: me() === "o1" ? "m1" : "o1", rank: "alarm", t: base }; if (k === "earlier") F.at = base - 7 * H + 190; if (k === "gap") F.at = base - 4 * H - 1800;
      if (k === "keep_reason" || k === "kept") { act("ask:keep"); if (k === "kept") F.reason = t("cv_keep_hint"); act("keep"); }
      if (["found", "nothing", "next"].includes(k)) { act("view:find"); F.colour = k === "nothing" ? "yellow" : "red"; act("find"); if (k === "next") act("next:s1"); }
      if (k === "plate_empty") { act("view:find"); act("plate"); }
      if (["packed", "share_name", "shared"].includes(k)) { CAMS.lock({ cameras: [yard], start: base - 5 * H - 600, end: base - 4 * H - 1800, days: 90, reason: t("cv_keep_hint") }, "o1"); act("view:proof"); act(`pack:${CAMS.locks[0]!.id}`); const p = CAMS.packs[0]; if (p && k !== "packed") { act(`ask:${p.id}`); if (k === "shared") F.viewer = "Kofi Mensah"; act(`share:${p.id}`); } }
      if (["answer_empty", "answered", "out_ask", "out", "quiet_recorder"].includes(k)) act("view:site"); if (k === "answer_empty" || k === "answered") { act(`ask:${CAMS.requests[0]!.id}`); if (k === "answered") F.words = t("cv_answer_hint"); act("answer:yes"); }
      if (k === "quiet_recorder") { QUIET = CAMS.recorders[0]!.id; CAMS.recorders[0]!.beat = base - 120; } if (k === "out_ask" || k === "out") act("ask:out"); if (k === "out") act("out");
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const f = el.dataset["field"] ?? "", v = plain(el.value).slice(0, 300);
    if (f === "at") { F.at = now() - Number(v) < 90 ? 0 : Number(v); draw(); document.getElementById("cAt")?.focus(); return; }
    if (f === "al_text" && OPEN) OPEN.text = v; else if (f === "reason" || f === "viewer" || f === "words" || f === "plate" || f === "why") F[f] = v; });
  document.addEventListener("change", (e) => { const el = e.target as HTMLSelectElement, p = el.dataset?.["pick"]; if (p === "site" || p === "colour" || p === "days") { F[p] = el.value; if (p === "site") draw(); } else if (p === "kind") F.kind = el.value as CaSeen; });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); const l = alive(); if (GATE.tick() || (l && GATE.open && !(document.activeElement instanceof HTMLInputElement && $("#screen").contains(document.activeElement)))) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
