/** The LynkCCTV recorder, the on-site keeper (build section 9; CCTV UPDATE, master blueprint section 89, emulator cctv.recorder). It
 *  stands on the site, writes the video of its cameras and works with no internet. The person who set it up sees what is recorded now,
 *  adds a camera and sees at once how many days then fit, stops or starts one, and sets how long video is kept. The real engine is
 *  ts/src/camlive.ts LiveCameras; pictures are drawings, never photos of anybody. Sample data only. */
import { eyeFieldHtml, eyeWords } from "../../../ts/src/eye.js";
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
import { uploadHtml } from "../../../ts/src/placeholder.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { camGridHtml, cvBad, type CvLook, type CvPicture } from "../../../ts/src/camview.js";
import { shaHex } from "../../../ts/src/sha256.js";
import { cdLast, cdMake } from "../../../ts/src/camcode.js";
import { LiveMovingIn, type MvKind } from "../../../ts/src/cammove.js";
import { CC_SOFT_WORDS, CC_WORDS, LiveConnect, ccNextHour, SandboxCameraDoor } from "../../../ts/src/camconnect.js";
import { cvBytesADay, cvDaysOnDisk, cvKeepDays, cvKeeperHealth, type CvKeeper } from "../../../ts/src/cctv.js";
import { CCTV_RULES } from "../../../ts/src/cctv.generated.js";
import { LivePower, pwWarn, pwWords } from "../../../ts/src/power.js";
import { camSample } from "../../../ts/src/camsample.js";

declare const DATA: Build & { brand: { body: string } };
const REC_VIEWS = ["recording", "add", "keeping"] as const, REC_WORD = { recording: "cv_r_now", add: "cv_r_add", keeping: "cv_r_store" } as const;
type Quality = keyof typeof CCTV_RULES.quality.kbps;
type Place = "public" | "staff" | "toilet";
const S: PanelState & { view: string; camera: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "recording", camera: "", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so every look and every answer is theirs. 8642 is the
 *  sample duress PIN: the screen looks the same but shows no cameras, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "o1", name: "Grace", role: "owner", pin: "4719", duress: "8642" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "cctv-recorder", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engine, with a sample shop
const now = (): number => Math.floor(Date.now() / 1000), me = (): string => GATE.me()?.person ?? "";
let W0 = camSample(""), CAMS = W0.cams, CAM = W0.cam, SITE = W0.site;
const PATH = "/cctv/recorder", num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n), clock = (n: number): string => C.clock(n * 1000);
const L: CvLook = { t, esc, icon: (id) => icon(id), clock };
/** What the person typed and chose. */
const DOOR = new SandboxCameraDoor(), LINK = new LiveConnect(DOOR), WELL: CvKeeper = { used_bp: 4200, disk_ok: true, heat_tenths_c: 520, busy_bp: 3100, late_s: 0, lost_bp: 0, spare_quiet_s: 2, clock_ok: true };
let KEEPER = WELL;
const moving = (): LiveMovingIn => new LiveMovingIn(CAMS, () => STAFF.staff.map((p) => ({ id: p.person, name: p.name })), (id) => camName(id), () => ({ name: t("cv_j_pname"), address: t("cv_v_col"), place: t("cv_r_where"), cameras: t("cv_cameras") }));
let MOVE = moving();
const F = { user: "", secret: "", name: "", place: "public" as Place, quality: "mid" as Quality, days: "30", msg: "", how: "", field: "", done: "", list: "cameras" as MvKind, paste: "", waiting: "", code: "", soft_at: "", at: "", names: {} as Record<string, string> };
function clear(): void { CLOUD.code = ""; CLOUD.last = ""; LINK.clear(); MOVE.report = null; F.paste = ""; F.waiting = ""; F.user = ""; F.secret = ""; F.name = ""; F.place = "public"; F.quality = "mid"; F.msg = ""; F.how = ""; F.field = ""; }
/** One recorder at the shop and its spare. */
function seed(): void {
  W0 = camSample(""); CAMS = W0.cams; CAM = W0.cam; SITE = W0.site; MOVE = moving(); F.list = "cameras"; clear(); DOOR.why = null; DOOR.care = null; DOOR.soft = null; LINK.later = []; F.soft_at = ""; F.code = ""; F.at = ""; DOOR.empty = false; DOOR.clock = 0; KEEPER = WELL; F.done = ""; F.names = {}; F.days = String(CAMS.site(SITE)!.keep_days);
  CAMS.addRecorder({ site: SITE, disk: 2_000_000_000_000, room: 8, spare: true }, "o1");
}
const mine = () => CAMS.recorders.filter((x) => x.site === SITE), cams = () => CAMS.cameras.filter((x) => x.site === SITE), camName = (id: string): string => F.names[id] ?? t(CAMS.camera(id)!.name);
const boss = (): boolean => CAMS.may(me(), "set_up");
const picture = (id: string): CvPicture => { const c = CAMS.camera(id)!; return { id, name: camName(id), scene: W0.scene[id] ?? "hall", state: MOVE.waiting[id] ? "offline" : c.at.state, since: c.at.t, at: now(), live: !c.off, masks: c.masks, seen: [] }; };
const live = (): string => JSON.stringify([cams().map((c) => [c.at.state, c.off, c.recorder]), mine().map((x) => CAMS.quiet(x.id)), LINK.later.map((x) => [x.camera, !!x.said]), Math.floor(now() / 60), S.online]);
const btn = (a: string, word: string, main = false): string => `<button class="${main ? "primary" : "secondary"}" data-act="${a}">${esc(t(word))}</button>`;
const error = (field: string): string => (F.msg && F.field === field ? noticeHtml(t, { level: "error", text: F.msg, field, how: F.how }) : "");
const facts = (...l: string[]): string => l.filter(Boolean).map((x) => `<bdi>${esc(x)}</bdi>`).join(" · ");
const choices = <K extends string>(name: string, now_: K, opts: readonly (readonly [K, string])[]): string => `<div class="acts" role="group" data-order="fixed" data-why="most_used">${opts.map(([v, w]) => `<button class="secondary" aria-pressed="${now_ === v}" data-act="${name}:${v}">${esc(t(w))}</button>`).join("")}</div>`;
/** The made-up backup power of this site says something else; the panel plays it. */
function cut(percent: number, minutes: number, ago = 0, source: "battery" | "mains" = "battery", worn = false): void { W0.power = new LivePower(now); W0.power.says(SITE, { t: now() + ago, source, percent, minutes, low: false, worn }); }
function recordingView(): string {
  const all = cams(), on = all.filter((c) => !c.off && c.at.state !== "offline" && c.at.state !== "not_recording" && CAMS.records(c.id)).length, moved = all.filter((c) => c.home && c.recorder !== c.home).length;
  const warn = pwWarn(W0.power.of(SITE), t, num);
  return `<h2>${esc(t("cv_r_now"))}</h2>${warn ? noticeHtml(t, { level: "warning", ...warn }) : ""}<section class="card" aria-labelledby="r_a"><h3 id="r_a">${esc(on === all.length ? t("cv_r_all", { n: num(on) }) : t("cv_r_some", { n: num(on), m: num(all.length) }))}</h3>
      ${warn ? "" : `<p>${esc(pwWords(W0.power.of(SITE), t, num))}</p>`}<p>${esc(t(S.online ? "cv_r_net" : "cv_r_nonet"))}</p><p>${esc(t(all.some((c) => CAMS.broken(c.id)) ? "cv_changed" : "cv_r_sealed"))}</p></section>
    ${moved ? noticeHtml(t, { level: "info", text: t("cv_r_moved", { n: num(moved) }) }) : ""}
    ${careHtml()}${camGridHtml(L, all.map((c) => picture(c.id)), null)}
    <section class="card" aria-labelledby="r_c"><h3 id="r_c">${esc(t("cv_cameras"))}</h3>${all.map((c) => `<div class="row"><div><strong>${esc(camName(c.id))}</strong><span class="sub">${facts(c.off ? t("cv_r_off_now") : c.at.state !== "ok" ? cvBad(L, c.at.state, c.at.t) : !CAMS.records(c.id) ? t("cv_r_staff") : t("cv_live"), t(quality(c.kbps)))}</span></div>${!boss() ? "" : MOVE.waiting[c.id] ? btn(`join:${c.id}`, "cv_n_go", true) : btn(`off:${c.id}`, c.off ? "cv_r_on" : "cv_r_off")}</div>${passwordHtml(c.id)}${softwareHtml(c.id)}`).join("")}</section>`;
}
/** A password that is easy to guess, and a new one made here: shown once, then only the recorder has it. */
function passwordHtml(id: string): string {
  const said = LINK.care?.camera === id ? LINK.care.said : null, word = said?.password ? `<p class="rcode" dir="ltr" data-names="off"><span>${esc(said.password)}</span></p>` : "";
  if (said?.ok) return `${noticeHtml(t, { level: "success", text: t("cv_e_done") })}${word}`; if (!boss()) return "";
  if (said && said.why === "not_private") return `${noticeHtml(t, { level: "warning", text: t("cv_e_open"), field: "" })}<div class="acts">${btn(`pass_yes:${id}`, "cv_e_yes", true)}${btn("pass_no", "cancel")}</div>`;
  const bad = !said ? "" : said.why === "unsure" ? noticeHtml(t, { level: "error", text: t("cv_e_unsure"), how: t("cv_e_unsure_how") }) + word : said.why === "not_taken" ? noticeHtml(t, { level: "error", text: t("cv_e_not"), how: t("cv_e_not_how") }) : noticeHtml(t, { level: "error", text: t("cv_n_answer"), how: t("cv_n_none_how") });
  return CAMS.camera(id)!.weak_password ? `${bad || noticeHtml(t, { level: "warning", text: t("cv_e_weak") })}<div class="acts">${btn(`pass:${id}`, "cv_e_new", true)}</div>` : "";
}
/** How far the clock of this place is ahead of the world's, in seconds. */
function zoneAhead(): number { const s = now(), p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: C.pack().tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(new Date(s * 1000)).map((x) => [x.type, Number(x.value)])); return Math.round((Date.UTC(p["year"]!, p["month"]! - 1, p["day"], p["hour"], p["minute"]) / 1000 - (s - (s % 60))) / 60) * 60; }
/** New software for one camera: the maker's own file and the code beside it, then the camera shows its picture again or the one thing to do is said. */
function softwareHtml(id: string): string {
  const x = LINK.soft?.camera === id ? LINK.soft : null; if (x?.said?.ok) return noticeHtml(t, { level: "success", text: t("cv_f_ok", { version: x.said.after }) }); if (!boss()) return "";
  const wait = LINK.later.find((q) => q.camera === id); if (wait && !x) return wait.said && !wait.said.ok ? `${noticeHtml(t, { level: "error", text: t(CC_SOFT_WORDS[wait.said.why][0]), how: t(CC_SOFT_WORDS[wait.said.why][1]) })}<div class="acts">${btn(`soft:${id}`, "cv_f_new", true)}${btn(`soft_drop:${id}`, "cv_sf_drop")}</div>` : `${noticeHtml(t, { level: "info", text: t("cv_sf_at", { time: `${C.date(wait.at * 1000)} · ${C.clock(wait.at * 1000)}` }) })}<div class="acts">${btn(`soft_drop:${id}`, "cv_sf_drop")}</div>`;
  if (!x) return CAMS.camera(id)!.old_software ? `${noticeHtml(t, { level: "warning", text: t("cv_e_old") })}<div class="acts">${btn(`soft:${id}`, "cv_f_new", true)}</div>` : "";
  const w = x.said && !x.said.ok ? CC_SOFT_WORDS[x.said.why] : null;
  return `<div class="card" role="group" aria-labelledby="r_sw"><h3 id="r_sw">${esc(t("cv_f_new"))}</h3><p>${esc(t("cv_f_how"))}</p>${w ? noticeHtml(t, { level: "error", text: t(w[0]), how: t(w[1]), field: "rCode" }) : ""}<div class="cv-pick"><input id="rFile" type="file" data-file="soft"><label class="secondary" for="rFile">${esc(t("cv_f_file"))}</label></div>${x.file ? uploadHtml(x.file.name, 100, "queued", t) : ""}<label class="field" for="rCode"><span>${esc(t("cv_f_code"))}</span><input id="rCode" data-field="code" value="${esc(F.code)}" placeholder="${esc(t("cv_f_hint"))}" dir="ltr" autocomplete="off" spellcheck="false"></label><label class="field" for="rSoftAt"><span>${esc(t("cv_when"))}</span><select id="rSoftAt" data-pick="soft_at" data-order="fixed" data-why="time_size"><option value="">${esc(t("cv_sf_now"))}</option>${Array.from({ length: 24 }, (_, i) => `<option value="${i}"${F.soft_at === String(i) ? " selected" : ""}>${esc(C.clock(ccNextHour(i, now(), zoneAhead()) * 1000))}</option>`).join("")}</select></label><p class="sub">${esc(t("cv_f_quiet"))}</p><div class="acts">${btn("soft_go", "cv_f_go", true)}${btn("soft_no", "cancel")}</div></div>`;
}
/** What the recorder needs from a person, the most pressing first; nothing when all is well. */
const CARE = { disk_full: "cv_n_h_disk_full", disk_failing: "cv_n_h_disk_failing", too_hot: "cv_n_h_too_hot", too_busy: "cv_n_h_too_busy", pictures_late: "cv_n_h_late", pictures_lost: "cv_n_h_late", spare_quiet: "cv_n_h_spare", clock_off: "cv_n_h_clock", no_spare: "cv_n_h_none" } as const;
function careHtml(): string { const h = cvKeeperHealth(KEEPER); return h.todo.length ? `<section class="card" aria-labelledby="r_h"><h3 id="r_h">${esc(t("cv_recorder"))}</h3>${h.todo.filter((x) => x !== "pictures_lost" || !h.todo.includes("pictures_late")).map((x, i) => noticeHtml(t, { level: h.state === "danger" && !i ? "warning" : "info", text: t(CARE[x]) })).join("")}</section>` : ""; }
/** Look, choose, sign in, connected: or the one thing to fix. */
function linkHtml(): string {
  const said = LINK.said, bad = said && !said.ok ? CC_WORDS[said.why] : null, off = said?.ok ? Math.round(Math.abs(said.clock_off_s) / 60) : 0;
  return `<section class="card" aria-labelledby="rLink"><h3 id="rLink">${esc(t(LINK.found ? "cv_cameras" : "cv_n_find"))}</h3>${LINK.found && !LINK.found.length ? noticeHtml(t, { level: "error", text: t("cv_n_none"), field: "rLink", how: t("cv_n_none_how") }) : ""}
    ${(LINK.found ?? []).map((c) => `<div class="row"><div><strong><bdi>${esc(c.name)}</bdi></strong><span class="sub"><bdi>${esc(c.hardware)}</bdi></span></div>${LINK.chosen?.id === c.id ? "" : btn(`choose:${c.id}`, "cv_n_go")}</div>`).join("")}
    ${LINK.chosen && !LINK.ready ? `${bad ? noticeHtml(t, { level: "error", text: t(bad[0]), field: "rPass", how: t(bad[1]) }) : ""}<label class="field" for="rUser"><span>${esc(t("cv_n_user"))}</span><input id="rUser" data-field="user" value="${esc(F.user)}" placeholder="admin" autocomplete="off" autocapitalize="off"></label><div class="field"><label for="rPass">${esc(t("cv_n_pass"))}</label>${eyeFieldHtml(t, { id: "rPass", words: eyeWords(t, t("cv_n_pass")), attrs: `data-field="secret" autocomplete="off" value="${esc(F.secret)}"` })}</div><div class="acts">${btn("connect", "cv_n_go", true)}</div>` : ""}
    ${said?.ok ? `${noticeHtml(t, { level: "success", text: t("cv_n_ok", { s: new Intl.NumberFormat(C.locale(), { maximumFractionDigits: 1 }).format(said.first_picture_ms / 1000) }) })}${said.video_only ? `<p>${esc(t("cv_at_only"))}</p>` : `<p class="sub"><bdi>${esc(`${said.maker} ${said.model}`)}</bdi></p>`}${off * 60 >= CCTV_RULES.connect.clock_s ? `<p>${esc(t("cv_n_clock", { n: num(off) }))}</p>` : ""}` : `<div class="acts">${btn("find", "cv_n_find", !LINK.found)}</div>${LINK.chosen || F.waiting ? "" : `${error("rAt")}<label class="field" for="rAt"><span>${esc(t("cv_at_label"))}</span><input id="rAt" data-field="at" value="${esc(F.at)}" placeholder="192.168.1.21" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false"></label>${F.msg && F.field === "rAt" ? "" : `<p class="sub">${esc(t("cv_at_how"))}</p>`}<div class="acts">${btn("typed", "cv_at_go")}</div>`}`}</section>`;
}
const quality = (kbps: number): string => (kbps <= CCTV_RULES.quality.kbps.low ? "cv_q_low" : kbps >= CCTV_RULES.quality.kbps.high ? "cv_q_high" : "cv_q_mid");
/** How many days fit once this camera writes too: seen before it is saved. */
function after(): number | null { const x = mine()[0]!, f = CAMS.forecast(x.id), more = cvBytesADay(CCTV_RULES.quality.kbps[F.quality], 1440, 4000); return cvDaysOnDisk(x.disk, f.daily + more); }
function addView(): string {
  const fit = after();
  return `<h2>${esc(t("cv_r_add"))}</h2>${linkHtml()}${!LINK.ready || F.waiting ? "" : `${error("rName")}<label class="field" for="rName"><span>${esc(t("cv_r_name"))}</span><input id="rName" data-field="name" value="${esc(F.name)}" placeholder="${esc(t("cv_s_yard"))}" autocomplete="off"></label>
    <section class="card" aria-labelledby="rPlace"><h3 id="rPlace">${esc(t("cv_r_where"))}</h3>${error("rPlace")}${choices("place", F.place, [["public", "cv_r_public"], ["staff", "cv_r_staffp"], ["toilet", "cv_r_toilet"]])}${F.place === "staff" ? `<p class="sub">${esc(t("cv_r_staff"))}</p>` : ""}</section>
    <section class="card" aria-labelledby="r_q"><h3 id="r_q">${esc(t("cv_r_quality"))}</h3>${choices("quality", F.quality, [["low", "cv_q_low"], ["mid", "cv_q_mid"], ["high", "cv_q_high"]])}<p role="status">${esc(fit === null ? "" : t("cv_r_after", { n: num(fit) }))}</p></section><div class="acts">${btn("save", "cv_r_add", true)}</div>${cams().length ? `<section class="card" aria-labelledby="r_sp"><h3 id="r_sp">${esc(t("cv_st_swap"))}</h3><p class="sub">${esc(t("cv_st_swap_how"))}</p><div class="acts">${cams().map((c) => `<button class="secondary" data-act="swap:${c.id}">${esc(camName(c.id))}</button>`).join("")}</div></section>` : ""}`}${LINK.chosen ? "" : moveHtml()}`;
}
/** Coming from another system: a list is checked row by row before anything is added (ts/src/cammove.ts). */
const MV = { name_missing: "cv_v_name", address_missing: "cv_v_address", not_home: "cv_v_home", twice: "cv_v_twice", there_already: "cv_v_there", never_here: "cv_r_never", unknown_place: "cv_v_place", no_room: "cv_r_full", unknown_person: "cv_v_person", unknown_camera: "cv_v_camera", unknown_date: "cv_v_date" } as const;
function moveHtml(): string {
  if (!boss()) return ""; const R = MOVE.report, bad = R?.rows.filter((r) => r.problem) ?? [];
  const said = !R ? "" : R.missing ? noticeHtml(t, { level: "error", text: t("cv_v_missing"), field: "rList", how: t("cv_v_missing_how") }) : `<p role="status"><strong>${esc(t("cv_v_ready", { n: num(R.good), m: num(bad.length) }))}</strong></p>${bad.slice(0, 20).map((r) => `<div class="row"><div><strong><bdi>${esc(r.name || t("cv_v_line", { n: num(r.row) }))}</bdi></strong><span class="sub">${esc(t(MV[r.problem!]))}</span></div></div>`).join("")}${R.good ? `<div class="acts">${btn("move_add", "cv_v_add", true)}</div>` : ""}`;
  return `<section class="card" aria-labelledby="r_mv"><h3 id="r_mv">${esc(t("cv_v_title"))}</h3><p class="sub">${esc(t("cv_v_how"))}</p>${choices("list", F.list, [["cameras", "cv_cameras"], ["people", "cv_v_people"]])}<label class="field" for="rList"><span>${esc(t("cv_v_label"))}</span><textarea id="rList" data-field="paste" data-sensitive rows="5" placeholder="${esc(F.list === "cameras" ? `${t("cv_j_pname")};${t("cv_v_col")}` : `${t("cv_j_pname")};${t("cv_cameras")}`)}" autocomplete="off">${esc(F.paste)}</textarea></label><div class="acts">${btn("move_check", "cv_v_check")}</div>${said}</section>`;
}
/** Copies in the cloud: video is locked here first, and only the owner's paper opens it without this recorder. The code is shown once. */
const REGION = { africa: "cv_k_africa", americas: "cv_k_americas", asia: "cv_k_asia", europe: "cv_k_europe", middle_east: "cv_k_middle_east", oceania: "cv_k_oceania" } as const;
type Region = keyof typeof REGION;
const CLOUD = { region: "africa" as Region, code: "", on: false, last: "" };
function cloudHtml(): string {
  const body_ = CLOUD.on ? `<p>${icon("ui-check")} ${esc(t("cv_k_on", { place: t(REGION[CLOUD.region]) }))}</p>` : GATE.role() !== "owner" ? noticeHtml(t, { level: "info", text: t("cv_k_owner") })
    : CLOUD.code ? `<p><strong>${esc(t("cv_k_write"))}</strong></p><p class="rcode" dir="ltr" data-names="off">${CLOUD.code.split("-").map((g) => `<span>${esc(g)}</span>`).join("")}</p><p>${esc(t("cv_k_lost"))}</p>${error("rLast")}<label class="field" for="rLast"><span>${esc(t("cv_k_last"))}</span><input id="rLast" data-sensitive data-field="last" value="${esc(CLOUD.last)}" autocomplete="off" autocapitalize="characters" dir="ltr"></label><div class="acts">${btn("cloud_on", "confirm", true)}</div>`
    : `<label class="field" for="rRegion"><span>${esc(t("cv_k_where"))}</span><select id="rRegion" data-pick="region" data-order="alpha">${(Object.keys(REGION) as Region[]).map((r) => `<option value="${r}"${r === CLOUD.region ? " selected" : ""}>${esc(t(REGION[r]))}</option>`).join("")}</select></label><div class="acts">${btn("cloud_code", "cv_k_start", true)}</div>`;
  return `<section class="card" aria-labelledby="r_cl"><h3 id="r_cl">${esc(t("cv_k_title"))}</h3><p class="sub">${esc(t("cv_k_how"))}</p>${body_}</section>`;
}
function keepingView(): string {
  const s = CAMS.site(SITE)!, most = cvKeepDays(CCTV_RULES.keep.days_max, CAMS.law.keep_days);
  return `<h2>${esc(t("cv_r_store"))}</h2>${mine().map((x) => { const f = CAMS.forecast(x.id), pc = Math.round((x.used * 100) / x.disk); return `<section class="card" aria-labelledby="k_${x.id}"><h3 id="k_${x.id}">${esc(t(x.spare ? "cv_r_spare" : "cv_recorder"))}</h3><div class="cv-bar" role="img" aria-label="${esc(t("cv_disk", { n: num(pc) }))}"><span class="cv-rec" style="inset-inline-start:0;inline-size:${pc}%"></span></div><p>${facts(t(CAMS.quiet(x.id) ? "cv_rec_quiet" : "cv_rec_ok"), t("cv_disk", { n: num(pc) }), f.days === null ? "" : t("cv_fits", { n: num(f.days) }))}</p></section>`; }).join("")}
    <section class="card" aria-labelledby="r_k"><h3 id="r_k">${esc(t("cv_r_days"))}</h3><p class="sub">${esc(t("cv_keeps", { n: num(CAMS.keepDays(s.id)) }))}</p>${error("rDays")}<label class="field" for="rDays"><span>${esc(t("cv_r_days_no"))}</span><input id="rDays" data-field="days" inputmode="numeric" value="${esc(F.days)}" placeholder="30" autocomplete="off"></label><p class="sub">${esc(t("cv_r_days_max", { n: num(most) }))}</p><div class="acts">${btn("keep", "save", true)}</div></section>${cloudHtml()}`;
}
const tell = (field: string, word: string, how: string): void => { F.field = field; F.msg = t(word); F.how = t(how); };
/** What this recorder does with a button; its own work only, never the alarms. */
function work(k: string, v: string): void {
  F.done = ""; F.msg = "";
  if (k === "place") F.place = v as Place; else if (k === "quality") F.quality = v as Quality;
  else if (k === "off") { const c = CAMS.camera(v); if (c) CAMS.change([v], { off: !c.off }, me()); }
  else if (k === "pass" || k === "pass_yes") { if (boss() && LINK.password(v, k === "pass_yes").ok) CAMS.strong(v, me()); } else if (k === "pass_no") LINK.care = null;
  else if (k === "soft") { if (boss()) { LINK.begin(v); F.code = ""; } } else if (k === "soft_no") LINK.soft = null; else if (k === "soft_drop") { if (boss()) LINK.drop(v); }
  else if (k === "soft_go") { const x = LINK.soft; if (x && boss() && F.soft_at) { if (LINK.plan(F.code, ccNextHour(Number(F.soft_at), now(), zoneAhead()), now())) { F.code = ""; F.soft_at = ""; } } else if (x && boss() && LINK.software(F.code)?.ok) { CAMS.renewed(x.camera, me()); F.code = ""; } }
  else if (k === "list") { F.list = v as MvKind; MOVE.report = null; }
  else if (k === "move_check") MOVE.read(F.paste, F.list, SITE, mine()[0]!.id);
  else if (k === "move_add") { const x = MOVE.join(SITE, mine()[0]!.id, me(), (id, name) => { F.names[id] = name; }); if (x.ok) { const people = F.list === "people"; clear(); if (!people) S.view = "recording"; F.done = t(people ? "saved" : "cv_v_added", { n: num(x.added ?? 0) }); } }
  else if (k === "join") { const to = MOVE.waiting[v]; if (to) { clear(); S.view = "add"; F.waiting = v; LINK.found = [{ id: v, address: to, name: camName(v), hardware: to }]; LINK.choose(v); } }
  else if (k === "find") LINK.look(); else if (k === "typed") { if (LINK.typed(F.at)) { F.at = ""; F.user = ""; F.secret = ""; } else tell("rAt", "cv_v_home", "cv_at_how"); } else if (k === "choose") { LINK.choose(v); F.user = ""; F.secret = ""; }
  else if (k === "swap" && LINK.ready) { const x = CAMS.swap(v, me()); if (x.ok) { clear(); S.view = "recording"; F.done = t("cv_r_added"); } }
  else if (k === "connect") { LINK.go(F.user, F.secret); F.secret = ""; if (LINK.ready && F.waiting) { const id = F.waiting; CAMS.arrived(id, me()); delete MOVE.waiting[id]; clear(); S.view = "recording"; F.done = t("cv_r_added"); } }                    // a password goes through once and is not kept
  else if (k === "save") {
    if (!LINK.ready) return;                                                   // only a camera that showed its picture is added
    const x = CAMS.addCamera({ site: SITE, name: F.name, place: F.place, kbps: CCTV_RULES.quality.kbps[F.quality], share_bp: 4000, recorder: mine()[0]!.id }, me());
    if (x.ok) { F.names[x.id!] = F.name.trim(); clear(); S.view = "recording"; F.done = t("cv_r_added"); }
    else if (x.why === "never_here") tell("rPlace", "cv_r_never", "cv_r_never_how"); else if (x.why === "recorder_full" || x.why === "higher_plan") tell("rName", "cv_r_full", "cv_r_full_how"); else tell("rName", "cv_need_name", "ga_need_how");
  } else if (k === "cloud_code") { if (GATE.role() === "owner") { CLOUD.code = cdMake(crypto.getRandomValues(new Uint8Array(35))); CLOUD.last = ""; } }
  else if (k === "cloud_on") { if (CLOUD.code && cdLast(CLOUD.code, CLOUD.last)) { CLOUD.on = true; CLOUD.code = ""; CLOUD.last = ""; } else tell("rLast", "cv_k_wrong", "cv_k_wrong_how"); }
  else if (k === "keep") { const x = CAMS.setKeep(SITE, /^\d{1,4}$/.test(F.days.trim()) ? Number(F.days.trim()) : -1, me()); if (x.ok) F.done = t("saved"); else tell("rDays", "cv_r_days_bad", x.why === "not_allowed" ? "fd_ask_manager" : "ga_need_how"); }
}
// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [...REC_VIEWS.map((v): Entry => ({ id: v, kind: "action", title: t(REC_WORD[v]), act: `view:${v}` }))],
  account: () => sampleAccount(t, GATE.role() || "manager", ["manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const tabsHtml = (): string => `<div class="tabs" role="tablist" data-order="fixed" data-why="most_used">${REC_VIEWS.map((v) => `<button type="button" role="tab" aria-selected="${S.view === v}" data-act="view:${v}">${esc(t(REC_WORD[v]))}</button>`).join("")}</div>`;
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "cctv.recorder", "Camera recorder", { short_side: 768, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** The recorder is a computer or a tablet that stays on the site, with a touch screen or with keys and no touch (catalog/devices.v1.json: the tablet); the panel chooses. */
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
let SHOWN = "";
function draw(): void { SHOWN = live(); drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): each tab and one camera; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH, step: S.view === "recording" ? undefined : S.view } : null),
    state: S, keys: ["view", "camera"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function back(): void { if (TRAIL?.canBack()) { clear(); TRAIL.back(); } else { clear(); S.view = "recording"; S.camera = ""; draw(); } }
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
  return `${tabsHtml()}${done}${S.view === "add" ? addView() : S.view === "keeping" ? keepingView() : recordingView()}`;
}
function act(a: string): void {
  const [k = "", v = ""] = a.split(":");
  if (GATE.act(a)) { if (!GATE.open) { clear(); F.done = ""; S.view = "recording"; S.camera = ""; } return; }
  if (k === "back") { back(); return; }
  if (GATE.limited) { if (k === "view" && (REC_VIEWS as readonly string[]).includes(v)) S.view = v; draw(); return; }
  if (k === "view") { clear(); F.done = ""; S.view = v; F.days = String(CAMS.site(SITE)!.keep_days); } else work(k, v); draw();
}
/** The sample recorders speak by themselves, as real ones do. */
function alive(): boolean { for (const c of LINK.due(now())) CAMS.renewed(c, "o1"); if (S.ticks % 25 === 0) W0.power.still(); if (S.ticks % 25 === 0) { for (const r of CAMS.recorders) if (r.id !== QUIET) CAMS.beat(r.id); CAMS.watchRecorders(); } return live() !== SHOWN; }
let QUIET = "";
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", ...REC_VIEWS, "one_stopped", "on_battery", "battery_low", "power_quiet", "battery_worn", "spare_working", "name_missing", "toilet", "high_quality", "added", "no_room", "found", "no_camera", "sign_in", "wrong_password", "no_picture", "connected", "clock_wrong", "address_wrong", "address_typed", "video_only", "needs_care", "days_wrong", "days_saved", "cloud_choose", "cloud_code", "cloud_wrong", "cloud_on", "weak_password", "password_line", "password_new", "password_refused", "password_unsure", "software_old", "software_file", "software_wrong", "software_refused", "software_quiet", "software_new", "software_later", "list_checked", "list_wrong", "list_people", "list_added", "list_sign_in"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); clear(); draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); CLOUD.on = false; CLOUD.region = "africa"; QUIET = ""; S.view = "recording"; const main_ = mine()[0]!;
      if ((REC_VIEWS as readonly string[]).includes(k)) act(`view:${k}`);
      if (k === "one_stopped") act(`off:${CAM["till"]!}`); if (k === "on_battery") cut(48, 45); if (k === "battery_low") cut(9, 6); if (k === "power_quiet") cut(100, 90, -400, "mains"); if (k === "battery_worn") cut(100, 90, 0, "mains", true);
      if (k === "spare_working") { QUIET = main_.id; main_.beat = now() - 120; CAMS.watchRecorders(); }
      const link = (): void => { act("find"); act("choose:f1"); F.user = "admin"; F.secret = "sample"; act("connect"); };
      if (k === "needs_care") KEEPER = { ...WELL, used_bp: 9200, heat_tenths_c: 910, spare_quiet_s: null };
      if (["found", "no_camera", "sign_in", "wrong_password", "no_picture", "connected", "clock_wrong"].includes(k)) { act("view:add"); { DOOR.empty = k === "no_camera"; DOOR.why = k === "wrong_password" || k === "no_picture" ? k : null; DOOR.clock = k === "clock_wrong" ? -7200 : 0; act("find"); if (k === "sign_in") act("choose:f1"); else if (k !== "found" && k !== "no_camera") link(); } }
      if (["address_wrong", "address_typed", "video_only"].includes(k)) { act("view:add"); act("find"); F.at = k === "address_wrong" ? "203.0.113.9" : k === "video_only" ? "rtsp://192.168.1.40/stream1" : "192.168.1.40"; act("typed"); if (k === "video_only") { F.user = "admin"; F.secret = "sample"; act("connect"); } }
      if (["name_missing", "toilet", "high_quality", "added", "no_room"].includes(k)) { act("view:add"); link(); if (k !== "name_missing") F.name = t("cv_s_hall"); if (k === "toilet") act("place:toilet"); if (k === "high_quality") act("quality:high"); if (k === "no_room") main_.room = 5; if (k !== "high_quality") act("save"); }
      if (k.startsWith("cloud_")) { act("view:keeping"); if (["cloud_code", "cloud_wrong", "cloud_on"].includes(k)) act("cloud_code"); if (k === "cloud_wrong") CLOUD.last = "00000"; if (k === "cloud_on") CLOUD.last = CLOUD.code.slice(-5); if (k === "cloud_wrong" || k === "cloud_on") act("cloud_on"); }
      if (k.startsWith("list_")) { act("view:add"); if (k === "list_people") { act("list:people"); F.paste = `Name;Cameras;Live;Recorded\nEric;All;Yes;Yes\nSam;All;Yes;No`; } else F.paste = k === "list_wrong" ? "Colour;Size\nRed;4" : `Name;Address;Place;Password\nCamera 31;192.168.1.31;Public;-\nCamera 32;192.168.1.32;Staff;-\nCamera 33;203.0.113.9;Public;-\nCamera 34;;Public;-\nCamera 35;192.168.1.35;Toilet;-`; act("move_check"); if (k === "list_added" || k === "list_sign_in") act("move_add"); if (k === "list_sign_in") act(`join:${Object.keys(MOVE.waiting)[0]!}`); }
      if (k === "weak_password" || k.startsWith("password_")) { CAMS.camera(CAM["door"]!)!.weak_password = true; DOOR.care = k === "password_refused" ? "not_taken" : k === "password_unsure" ? "unsure" : null; if (k !== "weak_password") act(`pass:${CAM["door"]!}`); if (k !== "weak_password" && k !== "password_line") act(`pass_yes:${CAM["door"]!}`); }
      if (k.startsWith("software_")) { const id = CAM["door"]!; CAMS.camera(id)!.old_software = true; if (k !== "software_old") { act(`soft:${id}`); LINK.soft!.file = { name: "dome4-2.4.bin", bytes: 1000, print: "0f".repeat(32) }; F.code = k === "software_wrong" ? "0f0f" : k === "software_file" ? "" : "0f".repeat(32); DOOR.soft = k === "software_refused" ? "not_taken" : k === "software_quiet" ? "not_back" : null; F.soft_at = k === "software_later" ? "3" : ""; if (k !== "software_file") act("soft_go"); } }
      if (k === "days_wrong" || k === "days_saved") { act("view:keeping"); F.days = k === "days_wrong" ? "999" : "14"; act("keep"); }
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const f = el.dataset["field"] ?? "", v = plain(el.value).slice(0, 300);
if (f === "code" || f === "at") F[f] = v; else if (f === "name" || f === "days" || f === "user") F[f] = v; else if (f === "paste") F.paste = el.value.slice(0, 200_000); else if (f === "last") CLOUD.last = v; else if (f === "secret") F.secret = el.value.slice(0, 128); });
  $("#screen").addEventListener("change", (e) => { const file = (e.target as HTMLInputElement).dataset["file"] === "soft" ? (e.target as HTMLInputElement).files?.[0] : undefined, x = LINK.soft; if (!file || !x) return;
    void (async () => { x.said = file.size > CCTV_RULES.camera_care.most_bytes ? { ok: false, why: "too_big" } : null; if (!x.said) x.file = { name: file.name, bytes: file.size, print: shaHex(new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()))) }; if (LINK.soft === x) draw(); })(); });
  $("#screen").addEventListener("change", (e) => { const el = e.target as HTMLSelectElement; if (el.dataset["pick"] === "soft_at") F.soft_at = el.value; else if (el.dataset["pick"] === "region" && el.value in REGION) { CLOUD.region = el.value as Region; draw(); } });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); const l = alive(); if (GATE.tick() || (l && GATE.open && !(document.activeElement instanceof HTMLInputElement && $("#screen").contains(document.activeElement)))) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
