/** The LynkCCTV desk (build section 9; CCTV UPDATE, master blueprint section 89): what needs somebody now, the cameras live and earlier,
 *  finding a moment, keeping it as proof, and how a site is doing. One part for every screen a person watches cameras on: the control room,
 *  the owner's phone and the guard's phone. It works only on the real engines (camlive.ts, camalarmlive.ts, camwatchlive.ts, camanswer.ts)
 *  and draws every picture with camview.ts. Who may do what is asked from those engines, never decided here. Words in web/cctv. */
import { tmPlace } from "./placetext.js";
import { alertListHtml, alertNoteHtml, alertRead, type AlertCard } from "./alertcard.js";
import { alertOrder, type AlertDo } from "./alerts.js";
import { noticeHtml } from "./errorbox.js";
import type { LiveCameras, CmRes, CmTool } from "./camlive.js";
import type { LiveCameraAlarms, CaAlarm, CaSeen } from "./camalarmlive.js";
import type { LiveCameraWatch, CwSeen } from "./camwatchlive.js";
import { cnWord, type LiveCameraAnswers, type CnOutcome } from "./camanswer.js";
import { camDayHtml, camGridHtml, camPictureHtml, cvAlarm, cvBad, cvWhat, type CvLook, type CvPicture, type CvScene } from "./camview.js";
import { CCTV_RULES } from "./cctv.generated.js";
import { EYES_LYING } from "./cctv.generated.js";
import { cvInside, cvLivePlan, cvUnturn, type CvProblem } from "./cctv.js";
import { CamPlay, PL_COLS, PL_ROW, PL_ROWS, PL_SPEEDS, plFile } from "./camplay.js";
import { pwWords, type LivePower } from "./power.js";
import { ckEmpty, type CkQuery, type CkThing } from "./camask.js";
import { shaHex } from "./sha256.js";
import { camCaseDesk } from "./camcasedesk.js";
import { camFigures } from "./camfigview.js";
import { camDrawing, camDrawSample } from "./camdraw.js";
import { camLinkView, lnLong } from "./camlinkview.js";
import { CamStick } from "./camstick.js";
import { camSettings, ST_COLS, ST_ROWS } from "./camset.js";
import type { LiveCameraCases } from "./camcaselive.js";
import type { LiveOwnAlerts } from "./camownlive.js";
import { caThem, caToday, type CaFact } from "./camassist.js";
import type { LiveVisitor } from "./camvisitor.js";
import type { CameraDoor } from "./camdoor.js";
import { insFindHtml, type InsLook, type LiveInstallers } from "./installers.js";
import { SignDesk, SN_PLATE, type SnHost, type SnNotice, type SnSign } from "./sitesign.js";

export const CAM_DESK_VIEWS = ["now", "cameras", "find", "cases", "proof", "figures", "site"] as const;
export const CAM_DESK_WORD = { now: "ga_r_now", cameras: "cv_cameras", find: "cv_find", cases: "cv_j_title", proof: "cv_proof", figures: "cv_fg_t", site: "cv_site" } as const;
export interface CamDeskHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; clock: (s: number) => string; date: (ms: number) => string; num: (n: number) => string;
  now: () => number; me: () => string; role: () => string; names: Readonly<Record<string, string>>; staff: () => readonly { id: string; name: string }[];
  /** Where the screen is: a view of the desk, or "camera" with the camera's id. */
  S: { view: string; camera: string };
  /** True on a screen that may be on the site itself: a silent alarm never shows there, nor why nothing may sound. */
  here?: () => boolean;
  /** How much the line carries, in kilobits a second; null when the desk is on the site itself and nothing has to be spared. */
  line?: () => number | null;
  /** The time zone of the place, the same one its clock is drawn in. */
  zone?: () => string; /** The locale times are written in. */ locale?: () => string;
  /** The language the person types in. */
  lang?: () => string;
  /** The panic button, on a phone somebody carries. */
  panic?: boolean;
  /** Who can fit cameras near a site (ts/src/installers.ts). */
  fitters?: { all: () => LiveInstallers; look: InsLook };
  /** The signs an owner prints for this place (ts/src/sitesign.ts). */
  signs?: SnHost;
  /** Asks for this device's microphone before speaking (ts/src/permissions.ts AccessGate); a control room has its own on the desk. */
  microphone?: () => Promise<boolean>; redraw?: () => void;
  /** This screen shows the sites on LynkMap (ts/src/cammap.ts): the desk leaves a place for it and lets a manager put cameras on it. */
  map?: boolean;
  /** A joystick works on this desk now (ts/src/camstick.ts). */
  stick?: () => boolean;
}
export interface CamDeskWorks { cams: LiveCameras; alarms: LiveCameraAlarms; watch: LiveCameraWatch; answers: LiveCameraAnswers; scene: Record<string, CvScene>; site: string; cases: LiveCameraCases; own: LiveOwnAlerts; /** Requests from the page behind the sign, and its address. */ visit?: LiveVisitor; /** Other apps and AI tools, and the cameras each may read about. */ door?: CameraDoor; /** What the backup power of each site says. */ power?: LivePower }
/** The page behind the sample shop's sign. */
const VISIT_AT = "shop.lynkomni.com/corner.shop/cctv";
export type CamDesk = ReturnType<typeof camDesk>;
export function camDesk(h: CamDeskHost, w0: CamDeskWorks) {
  const { t, esc, icon, clock, num, now, me, S, names: NAME } = h, H = 3600;
  let CAMS = w0.cams, A = w0.alarms, Q = w0.watch, N = w0.answers, SCENE = w0.scene, WORKS = w0;
  const when = (s: number): string => `${h.date(s * 1000)} · ${clock(s)}`, L: CvLook = { t, esc, icon, clock, num };
  const PL = new CamPlay(() => CAMS.now());
  const F = { get at(): number { return PL.at(); }, set at(v: number) { PL.go(v); }, pl_time: "", reason: "", viewer: "", words: "", only: "", plate: "", why: "", ask: "", msg: "", how: "", where: "", done: "", site: w0.site, kind: "vehicle" as CaSeen, colour: "", days: "1", from: "", link: "", next: "", moved: "", ask_words: "", clear_why: "", case_title: "", case_note: "", case_person: "", case_part: "reported_by", case_fix: "", case_why: "", case_end: "solved", case_second: "", put: "", put_at: "", put_dir: "0", put_far: "20", own_words: "", own_also: "", own_there: "yes", own_open: "", own_close: "", hours: "72" };
  let OPEN: { id: string; what: "outcome" | "done" | "pass"; text: string; missing: boolean; outcome?: CnOutcome } | null = null;
  let THEM: { of: string; all: { id: string; fits: boolean }[] } = { of: "", all: [] }, FOUND: CwSeen[] | null = null, ALIKE = "", ASKED: CkQuery | null = null;
  function clear(): void { for (const k of ["reason", "viewer", "words", "only", "plate", "why", "ask", "msg", "how", "where", "from", "link", "next", "moved", "clear_why", "pl_time"] as const) F[k] = ""; OPEN = null; }
  const siteName = (id: string): string => CAMS.site(id)?.name ?? "", camName = (id: string): string => t(CAMS.camera(id)?.name ?? "");
  const boss = (): boolean => h.role() === "manager" || h.role() === "owner";
  /** A moment of earlier to the second: with minutes only, nobody sees a picture move on. */
  const sharp = (s: number): string => new Intl.DateTimeFormat(h.locale?.() ?? "en", { timeStyle: "medium", ...(h.zone ? { timeZone: h.zone() } : {}) }).format(new Date(s * 1000));
  /** How far the place's clock is ahead of the world's, in seconds. */
  function ahead(s: number): number { if (!h.zone) return CAMS.offset; const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: h.zone(), hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(new Date(s * 1000)).map((x) => [x.type, Number(x.value)])); return Math.round((Date.UTC(p["year"]!, p["month"]! - 1, p["day"], p["hour"], p["minute"]) / 1000 - (s - (s % 60))) / 60) * 60; }
  /** What a camera shows at a moment: its own picture, what was seen then, and the areas nobody may see. */
  function picture(id: string, at = 0, stamp = ""): CvPicture {
    const c = CAMS.camera(id)!, T = at || now(), al = A.alarms.some((a) => a.camera === id && !a.done && a.level === "check") && !at, was = Q.seen.filter((s) => s.camera === id && at && s.from <= at && at <= s.to);
    const gone = !!at && CAMS.missing(id, at - 5, at + 5).length > 0 && at < now() - 60;
    return { id, name: camName(id), scene: SCENE[id]!, box: null, turned: c.turned ?? 0, ...(at ? { sharp: sharp(at) } : {}), state: at ? "ok" : c.at.state, blur: CAMS.clearUntil(me(), id) === 0, novideo: gone, since: at ? at : c.at.t, at: T, live: !at, masks: c.masks, seen: at ? was.map((s) => ({ kind: s.kind, at: s.at })) : al ? [{ kind: "person", at: [5200, 8900] }] : [], ...(stamp ? { stamp } : {}) };
  }

  // ---- the live alerts
  /** What an alert of the owner's own is about: their words, or since when nobody was seen. */
  const ownWord = (a: CaAlarm): string => (a.kind !== "own" || !a.zone ? "" : a.zone.startsWith("full:") ? t("cv_fg_full", { n: num(FG.figures.limit(a.zone.slice(5)) ?? 0) }) : a.zone.startsWith("nobody:") ? t("cv_st_nobody_since", { time: when(WORKS.own.empty(a.zone.slice(7))) }) : WORKS.own.rules.find((r) => r.id === a.zone)?.text ?? "");
  const card = (a: CaAlarm): AlertCard => ({ id: a.id, word: cnWord(a), text: `${siteName(a.site)}${a.camera ? `, ${camName(a.camera)}` : ""}: ${cvAlarm(L, a.kind)}`, st: N.state(a.id)!, minutes: Math.floor((now() - a.t) / 60), me: me(), name: (id) => NAME[id] ?? "", num, answer: true, manages: boss(), people: h.staff(),
    open: OPEN?.id === a.id && OPEN.what !== "outcome" ? { what: OPEN.what, text: OPEN.text, missing: OPEN.missing } : null, when: clock, more: [...(ownWord(a) ? [ownWord(a)] : []), ...(a.why && a.why.by ? [t("cv_why", { what: cvWhat(L, a.why.kind), n: num(a.why.sure) })] : []), ...(a.times > 1 ? [t("cv_times", { n: num(a.times) })] : [])], extra: S.view === "camera" || !a.camera || OPEN?.id === a.id ? [] : [{ label: t("cv_see"), act: `alarm:${a.id}` }] });
  function alertsHtml(list: readonly CaAlarm[]): string {
    const ask = OPEN?.what === "outcome" && list.some((a) => a.id === OPEN!.id) ? `<div class="card" role="group" aria-labelledby="cOut"><p id="cOut"><strong>${esc(t("cv_what"))}</strong></p><div class="acts">${CCTV_RULES.alarm.outcomes.map((o) => btn(`was:${o}`, o === "real" ? "cv_was_real" : o === "false" ? "cv_was_false" : "cv_was_test")).join("")}${btn("al:shut:x", "back")}</div></div>` : "";
    return alertListHtml(t, alertOrder(list.map((a) => ({ ...a, about: a.camera ?? a.site, word: cnWord(a), opened: a.t }))).map((x) => card(A.alarms.find((a) => a.id === x.id)!)), num) + ask;
  }
  const btn = (a: string, word: string, main = false, off = false): string => `<button class="${main ? "primary" : "secondary"}" data-act="${a}"${off ? " disabled" : ""}>${esc(t(word))}</button>`;
  const field = (id: string, key: string, word: string, hint: string, value: string, mode = ""): string => `<label class="field" for="${id}"><span>${esc(t(word))}</span><input id="${id}" data-field="${key}" value="${esc(value)}" placeholder="${esc(hint)}" autocomplete="off"${mode ? ` inputmode="${mode}"` : ""}></label>`;
  const error = (where: string, id: string): string => (F.msg && F.where === where ? noticeHtml(t, { level: "error", text: F.msg, field: id, how: F.how }) : "");
  const facts = (...l: string[]): string => l.filter(Boolean).map((x) => `<bdi>${esc(x)}</bdi>`).join(" · ");
  const choose = (id: string, key: string, word: string, value: string, opts: readonly (readonly [string, string])[], order = 'data-order="alpha"'): string => `<label class="field" for="${id}"><span>${esc(t(word))}</span><select id="${id}" data-pick="${key}" ${order}>${opts.map(([v, w]) => `<option value="${esc(v)}"${v === value ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></label>`;
  const sitePick = (): string => (CAMS.sites.length > 1 ? choose("cSite", "site", "cv_which", F.site, CAMS.sites.map((s) => [s.id, s.name] as const)) : "");
  const MODE = { open: "cv_open", closed: "cv_closed", away: "cv_away" } as const;
  /** Everybody out: asked once more, because every wall shows it at once. */
  function outHtml(): string {
    const at = A.evacuating[F.site]; if (at) return `${alertNoteHtml(t, { word: "urgent", text: t("cv_out_on", { time: clock(at.t) }) })}${boss() ? `<div class="acts">${btn("clear", "cv_out_end", true)}</div>` : `<p>${esc(t("fd_ask_manager"))}</p>`}`;
    return F.ask === "out" ? `<div class="card" role="alertdialog" aria-labelledby="cAll"><p id="cAll"><strong>${esc(t("cv_out_sure", { site: siteName(F.site) }))}</strong></p><div class="acts">${btn("out", "cv_out_yes", true)}${btn("ask:", "cancel")}</div></div>` : `<button class="secondary urgent" data-act="ask:out">${icon("ui-warning")}${esc(t("cv_out"))}</button>`;
  }
  /** What LynkAssist found in the site's own records besides the open alarms; the owner or a manager acts on it. */
  const factWord = (f: CaFact): string => {
    if (f.what === "camera") { const c = CAMS.camera(f.source)!; return facts(camName(c.id), badWord(c.id, c.at.state as CvProblem)); } if (f.what === "recorder") return esc(t("cv_rec_quiet")); if (f.what === "disk") return esc(t("cv_disk", { n: num(f.n) }));
    if (f.what === "plate") { const m = Q.matches.find((x) => x.id === f.source)!; return facts(t("cv_match", { why: Q.plates.find((p) => p.id === m.list)?.note ?? "" }), camName(m.camera)); } const q = CAMS.requests.find((x) => x.id === f.source)!; return facts(t(q.kind === "see" ? "cv_ask_see" : "cv_ask_remove"), t(f.what === "late" ? "cv_t_late" : "cv_answer_by", { date: h.date(q.due * 1000) }));
  };
  const powerWord = (site: string): string => (WORKS.power ? pwWords(WORKS.power.of(site), t, num) : "");
  function todayHtml(): string {
    if (!boss()) return ""; const all = CAMS.sites.flatMap((x) => caToday(A, Q, x.id, me()).map((f) => ({ f, site: x.id }))).slice(0, 6);
    const power = CAMS.sites.filter((x) => WORKS.power?.needs(x.id)).map((x) => `<div class="row"><div><strong>${esc(powerWord(x.id))}</strong><span class="sub">${facts(siteName(x.id), t("pw_t"))}</span></div>${btn(`site:${x.id}`, "cv_show_site")}</div>`).join("");
    return all.length || power ? `<section class="card" aria-labelledby="c_as"><h3 id="c_as">${esc(t("cv_t_today"))}</h3>${power}${all.map(({ f, site }) => `<div class="row"><div><strong>${factWord(f)}</strong><span class="sub">${esc(siteName(site))}</span></div>${btn(f.what === "camera" ? `camera:${f.source}` : f.what === "plate" ? "view:find" : `site:${site}`, f.what === "camera" ? "cv_see" : f.what === "plate" ? "cv_find" : "cv_show_site")}</div>`).join("")}</section>` : "";
  }
  function nowView(): string {
    const list = N.open(null, h.here?.() ?? false);
    return `<h2>${esc(t("ga_r_now"))}</h2>${h.panic ? `<section class="card" aria-labelledby="c_h"><button class="secondary urgent" id="c_h" data-act="panic">${icon("ui-warning")}${esc(t("cv_p_press"))}</button><p class="sub">${esc(t("cv_p_how"))}</p></section>` : ""}${list.length ? alertsHtml(list) : `<p class="sub">${esc(t("ga_r_calm"))}</p>`}
      ${SET.nowHtml()}${todayHtml()}<section class="card" aria-labelledby="c_s"><h3 id="c_s">${esc(t("cv_sites"))}</h3>${CAMS.sites.map((s) => { const bad = CAMS.problems(s.id); return `<div class="row"><div><strong>${esc(s.name)}</strong><span class="sub">${facts(t(MODE[CAMS.mode(s.id)]), t("cv_score", { n: num(CAMS.score(s.id)) }))}</span>${bad.map((b) => `<span class="sub">${facts(camName(b.camera), badWord(b.camera, b.what))}</span>`).join("")}</div>${btn(`site:${s.id}`, "cv_show_site")}</div>`; }).join("")}</section>${h.map ? `<section class="card" aria-labelledby="c_mp"><h3 id="c_mp">${esc(t("cv_mp_t"))}</h3><p class="sub">${esc(t("cv_mp_how"))}</p><div data-cammap></div></section>` : ""}`;
  }
  /** Many cameras at once: each as big as the line allows, an alarm first; what does not fit says so (core/cctv.py live_plan). */
  function camerasView(): string {
    const all = CAMS.cameras.filter((c) => c.site === F.site), line = h.line?.() ?? null, S0 = CCTV_RULES.live.small_kbps;
    const plan = line === null ? null : cvLivePlan(line, all.map((c) => ({ full: c.kbps, small: Math.min(S0, c.kbps), rank: A.alarms.some((a) => a.camera === c.id && !a.done) ? 0 : 2 })));
    const ids = all.map((c) => c.id), show = PL.shown(me(), ids, (id) => A.alarms.some((a) => a.camera === id && !a.done)), row = PL.arrange(me()).row;
    return `<h2>${esc(t("cv_cameras"))}</h2>${sitePick()}${SET.findHtml()}${camGridHtml(L, show.filter((id) => SET.fits(CAMS.camera(id)!)).map((id) => { const [k, n] = plan?.[ids.indexOf(id)] ?? ["full", null]; return { ...picture(id), ...(k === "off" ? { off: true } : n ? { still: n } : {}) }; }), (id) => `camera:${id}`, row)}${arrangeHtml(ids)}${BD.html(F.site)}`;
  }
  /** Everybody arranges the cameras for themself: which, in what order, how many in a row, and whether they change by themselves. */
  function arrangeHtml(ids: readonly string[]): string {
    const go = `<div class="acts"><button class="secondary" aria-pressed="${PL.arranging}" data-act="pl:arrange">${esc(t("cv_pl_arrange"))}</button></div>`; if (!PL.arranging) return go; const m = PL.arrange(me());
    return `${go}<section class="card" aria-labelledby="c_ar"><h3 id="c_ar">${esc(t("cv_pl_arrange"))}</h3><p class="sub">${esc(t("cv_pl_mine"))}</p>${choose("cRow", "pl_row", "cv_pl_row", String(m.row), [["0", t("cv_pl_fit")], ...PL_ROW.map((n) => [String(n), num(n)] as const)], 'data-order="fixed" data-why="time_size"')}
      <div class="row"><div><strong>${esc(t("cv_pl_turn"))}</strong><span class="sub">${esc(t("cv_pl_turn_how", { n: num(CamPlay.each), s: num(CamPlay.turnS) }))}</span></div>${btn("pl:turn", m.turn ? "cv_x_off" : "cv_x_on")}</div>${PL.ordered(me(), ids).map((id, i) => `<div class="row"><div><strong>${esc(camName(id))}</strong><span class="sub">${esc(t(m.off.includes(id) ? "cv_x_is_off" : "cv_x_is_on"))}</span></div><div class="acts cv-order">${i ? `<button class="secondary" data-act="pl:first:${id}" aria-label="${esc(`${t("cv_pl_forward")}: ${camName(id)}`)}">${esc(t("cv_pl_forward"))}</button>` : ""}<button class="secondary" data-act="pl:show:${id}" aria-label="${esc(`${t(m.off.includes(id) ? "cv_x_on" : "cv_x_off")}: ${camName(id)}`)}">${esc(t(m.off.includes(id) ? "cv_x_on" : "cv_x_off"))}</button></div></div>`).join("")}</section>`;
  }
  /** The picture itself, as far as the person zoomed in, with the parts to choose from on top while they choose. */
  function bigHtml(c: string): string {
    const T = now(), D = SET.drawing(), pick = D ? null : PL.parts, areas = SET.showing() ? A.zones.filter((z) => z.camera === c).map((z) => z.points) : [];
    if (D) return `<figure class="cv-big cv-parts">${camPictureHtml(L, { ...picture(c, F.at), areas })}<div class="cv-part-grid" style="--cols:${ST_COLS}" role="group" aria-label="${esc(t(D.what === "cover" ? "cv_st_covers" : "cv_st_areas"))}">${Array.from({ length: ST_COLS * ST_ROWS }, (_, i) => `<button type="button" data-act="st:tap:${i}" aria-pressed="${D.first === i}" aria-label="${esc(t("cv_pl_part_n", { n: num(i + 1) }))}"></button>`).join("")}</div></figure>`;
    return `<figure class="cv-big${pick ? " cv-parts" : ""}">${camPictureHtml(L, { ...picture(c, F.at, `${NAME[me()] ?? ""} · ${clock(T)}`), areas, box: pick ? null : PL.box() ?? (F.at ? null : FG.part(c)) })}${pick ? "" : FG.over(c)}${pick ? `<div class="cv-part-grid" style="--cols:${PL_COLS}" role="group" aria-label="${esc(t("cv_pl_part"))}">${Array.from({ length: PL_COLS * PL_ROWS }, (_, i) => `<button type="button" data-act="pl:part:${i}" aria-pressed="${pick.includes(i)}" aria-label="${esc(t("cv_pl_part_n", { n: num(i + 1) }))}"></button>`).join("")}</div>` : ""}</figure>`;
  }
  const fixed = (inside: string, word = ""): string => `<div class="acts" data-order="fixed" data-why="most_used"${word ? ` role="group" aria-label="${esc(t(word))}"` : ""}>${inside}</div>`;
  function zoomHtml(c: string): string {
    const pan = PL.zoom > 1 ? fixed((["left", "right", "up", "down"] as const).map((d) => `<button class="secondary" data-act="pl:pan:${d}" aria-label="${esc(`${t("cv_pl_look")}: ${t(MOVE[d])}`)}">${esc(t(MOVE[d]))}</button>`).join(""), "cv_pl_look") : "";
    return `${error("still", "cStill")}${fixed(`<button class="secondary" aria-pressed="${PL.full}" data-act="pl:full">${esc(t("cv_pl_full"))}</button>${btn("pl:in", "cv_pl_in", false, PL.zoom >= 8)}${PL.zoom > 1 ? btn("pl:out", "cv_pl_out") : ""}${CAMS.can(me(), c, "export") ? btn("pl:still", "cv_pl_still") : ""}`)}${PL.zoom > 1 ? `<p role="status">${esc(t("cv_pl_zoomed", { n: num(PL.zoom) }))}</p>` : ""}${pan}`;
  }
  /** Going back and on in what was recorded, at the speed the person wants. */
  function playHtml(): string {
    const at = F.at; if (!at) return fixed(btn("pl:step:-10", "cv_pl_b10"));
    return `${fixed(`${btn("pl:step:-10", "cv_pl_b10")}${btn("pl:step:-1", "cv_pl_b1")}${btn("pl:play", PL.playing ? "cv_pl_pause" : "cv_pl_play", true)}${btn("pl:step:1", "cv_pl_o1")}${btn("pl:step:10", "cv_pl_o10")}`)}${fixed(PL_SPEEDS.map((n) => `<button class="secondary" aria-pressed="${PL.speed === n}" data-act="pl:speed:${n}">${`×${esc(num(n))}`}</button>`).join(""), "cv_pl_speed")}`;
  }
  const happened = (c: string): number[] => [...A.alarms.filter((a) => a.camera === c).map((a) => a.t), ...(CAMS.can(me(), c, "recorded") ? Q.seen.filter((s) => s.camera === c).map((s) => s.from + 5) : [])];
  /** The other cameras of the place at the same moment, the ones next door first. */
  function besideHtml(c: string): string {
    const go = `<div class="acts"><button class="secondary" aria-pressed="${PL.beside}" data-act="pl:beside">${esc(t("cv_pl_beside"))}</button></div>`; if (!PL.beside) return go; const what = F.at ? "recorded" : "live", door = Q.near.filter((n) => n.a === c || n.b === c).map((n) => (n.a === c ? n.b : n.a)), all = CAMS.cameras.filter((x) => x.site === CAMS.camera(c)!.site && x.id !== c && CAMS.can(me(), x.id, what)).sort((a, b) => Number(door.includes(b.id)) - Number(door.includes(a.id)));
    return `${go}<p class="sub">${esc(t("cv_pl_beside_how"))}</p>${camGridHtml(L, all.map((x) => picture(x.id, F.at)), (id) => `pl:to:${id}`)}`;
  }
  function earlierHtml(c: string): string {
    const T = now(), at = F.at || T, off = ahead(at), from = PL.dayOf(at, off), until = from + 24 * H, end = Math.min(T, until), today = until > T, first = PL.dayOf(T - CAMS.keepDays(CAMS.camera(c)!.site) * 24 * H, off);
    const strip = PL.strip ? `<div class="cv-strip">${Array.from({ length: 8 }, (_, i) => Math.round(from + ((end - from) * (i + 0.5)) / 8)).map((x) => `<button type="button" class="cv-tile" data-act="pl:go:${x}">${camPictureHtml(L, picture(c, x))}</button>`).join("")}</div>` : "";
    return `<section class="card" aria-labelledby="c_e"><h3 id="c_e">${esc(t("cv_earlier"))}</h3>${error("camera", "cAt")}<p><strong>${esc(h.date(from * 1000 + 12 * H * 1000))}</strong></p>${fixed(`${btn("pl:day:-1", "cv_pl_before", false, from <= first)}${btn("pl:day:1", "cv_pl_after", false, today)}${F.at ? btn("live", "cv_go_live", true) : ""}`)}${camDayHtml(L, { from, until, now: T, at, gaps: CAMS.missing(c, from, Math.min(until, T - 120)), alarms: A.alarms.filter((a) => a.camera === c).map((a) => a.t), id: "cAt" })}${playHtml()}
      ${error("time", "cTime")}${field("cTime", "pl_time", "cv_pl_when", "14:30", F.pl_time, "numeric")}${fixed(`${btn("pl:time", "cv_pl_go")}${btn("pl:prev", "cv_pl_prev")}${btn("pl:next", "cv_pl_next")}<button class="secondary" aria-pressed="${PL.strip}" data-act="pl:strip">${esc(t("cv_pl_strip"))}</button>`)}${F.where === "none" ? noticeHtml(t, { level: "info", text: F.msg }) : ""}${strip}${besideHtml(c)}</section>`;
  }
  /** Movement in the parts of the picture somebody taps, over the last seven days. */
  function partHtml(c: string): string {
    if (!CAMS.can(me(), c, "recorded") || !CAMS.has("search")) return ""; const n = PL.parts;
    return `<section class="card" aria-label="${esc(t("cv_pl_part"))}"><div class="acts"><button class="secondary" aria-pressed="${!!n}" data-act="pl:parts">${esc(t("cv_pl_part"))}</button></div>${n ? `<p>${esc(t("cv_pl_part_how"))}</p><div class="acts">${btn("pl:search", "cv_find", true, !n.length)}</div>${FOUND ? (FOUND.length ? `<p role="status">${esc(t("cv_found", { n: num(FOUND.length) }))}</p>${FOUND.slice(0, 8).map((s) => found(s)).join("")}` : `<p class="sub">${esc(t("cv_nothing"))}</p>`) : ""}` : ""}</section>`;
  }
  /** From now to earlier is another right than watching now, and another line in the log. */
  function early(at: number): void { if (at && !F.at) { const r = CAMS.look(me(), S.camera, "recorded"); if (!r.ok) { no("camera", r); return; } } const T = now(), first = T - CAMS.keepDays(CAMS.camera(S.camera)!.site) * 24 * H; PL.go(at && Math.max(first, Math.min(T, Math.round(at)))); }
  function playAct(v: string, x: string): void {
    const c = S.camera, off = ahead(F.at || now()), cam = CAMS.camera(c), ids = CAMS.cameras.filter((q) => q.site === F.site).map((q) => q.id);
    if (v === "arrange") PL.arranging = !PL.arranging; else if (v === "turn") { const m = PL.arrange(me()); m.turn = !m.turn; } else if (v === "first") PL.forward(me(), x, ids); else if (v === "show") PL.toggle(me(), x, ids);
    else if (v === "file") { const s = CAMS.stills.find((q) => q.id === x), pic = document.querySelector<SVGSVGElement>(`[data-still="${x}"] svg`); if (s && pic) plFile(pic, `${camName(s.camera)} ${when(s.at)}`.replace(/[^\p{L}\p{N} ._-]+/gu, "-"), (ok) => { if (!ok) { tell(`still:${x}`, "ga_p_not_done", "fd_ask_manager"); h.redraw?.(); } }); }
    else if (!cam) return;
    else if (v === "full") PL.full = !PL.full; else if (v === "in" || v === "out") PL.closer(v === "in" ? 1 : -1); else if (v === "whole") PL.whole(); else if (v === "pan") PL.pan(x === "left" ? -1 : x === "right" ? 1 : 0, x === "up" ? -1 : x === "down" ? 1 : 0);
    else if (v === "still") { const r = CAMS.still(c, F.at, me()); if (r.ok) F.done = t("cv_pl_still_ok", { x: t("cv_proof") }); else no("still", r); }
    else if (v === "step") early((F.at || now()) + Number(x)); else if (v === "play") PL.play(); else if (v === "speed") PL.setSpeed(Number(x)); else if (v === "go") early(Number(x));
    else if (v === "day") early((F.at || now()) + Number(x) * 24 * H);
    else if (v === "time") { const at = PL.typed(F.pl_time, PL.dayOf(F.at || now(), off)); if (at === null) tell("time", "cv_pl_bad", "cv_pl_bad_how"); else if (at > now()) tell("time", "cv_pl_later", "cv_v_e_time"); else { early(at); F.pl_time = ""; } }
    else if (v === "prev" || v === "next") { const at = PL.near(happened(c), v === "next" ? 1 : -1); if (at) early(at); else { F.where = "none"; F.msg = t("cv_pl_none"); } }
    else if (v === "strip") PL.strip = !PL.strip; else if (v === "beside") PL.beside = !PL.beside; else if (v === "to") { const at = F.at; look(x, at); PL.beside = true; }
    else if (v === "parts") { PL.parts = PL.parts ? null : []; FOUND = null; } else if (v === "part") { PL.tapPart(Number(x)); FOUND = null; }
    else if (v === "search" && PL.parts?.length) { const areas = PL.parts.map((i) => CamPlay.square(i).map((p) => cvUnturn(p, cam.turned ?? 0))); ASKED = null; ALIKE = ""; FOUND = (Q.find({ cameras: [c], from: now() - 7 * 24 * H, until: now() + 1 }, me()) ?? []).filter((s) => areas.some((a) => cvInside(a, s.at))); }
  }
  function cameraView(): string {
    const c = CAMS.camera(S.camera)!, list = N.open(null, h.here?.() ?? false).filter((a) => a.camera === c.id), T = now(), mine = Q.moving[c.id], other = mine && mine.who !== me() && T - mine.t < CCTV_RULES.ptz.hold_s ? NAME[mine.who] ?? "" : "";
    const move = !c.ptz || F.at ? "" : `<section class="card" aria-labelledby="c_m"><h3 id="c_m">${esc(t("cv_move"))}</h3>${other ? `<p>${esc(t("cv_in_use", { name: other }))}</p>` : ""}<div class="acts" data-order="fixed" data-why="most_used">${(["left", "right", "up", "down", "near", "far"] as const).map((d) => btn(`move:${d}`, MOVE[d])).join("")}</div>${F.moved ? `<p role="status">${esc(t("cv_m"))}</p>` : ""}${h.stick?.() ? `<p class="sub">${esc(t("cv_js"))}</p>` : ""}</section>`;
    const keep = !boss() ? "" : F.ask === "keep" ? `${error("reason", "cReason")}${field("cReason", "reason", "cv_keep_why", t("cv_keep_hint"), F.reason)}<div class="acts">${btn("keep", "cv_keep", true)}${btn("ask:", "cancel")}</div>` : `<div class="acts">${btn("ask:keep", "cv_keep")}</div>`;
    if (PL.full) return `${alertsHtml(list)}<div class="cv-full">${bigHtml(c.id)}${zoomHtml(c.id)}${playHtml()}</div>`;
    return `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button><h2>${esc(camName(c.id))}</h2><p class="sub">${esc(siteName(c.site))}</p>${alertsHtml(list)}${bigHtml(c.id)}<div id="cStill" class="cv-under">${zoomHtml(c.id)}</div>${CAMS.camera(c.id)?.note ? `<p class="sub"><bdi>${esc(CAMS.camera(c.id)!.note!)}</bdi></p>` : ""}${SET.cameraHtml(c.id)}${blurHtml(c.id)}${toolsHtml(c.id)}
      ${earlierHtml(c.id)}${FG.cameraHtml(c.id)}${partHtml(c.id)}${LN.cameraHtml(c.id)}${move}<section class="card" aria-labelledby="c_k"><h3 id="c_k">${esc(t("cv_keep_title"))}</h3><p class="sub">${esc(t("cv_keep_how"))}</p>${keep || `<p class="sub">${esc(t("fd_ask_manager"))}</p>`}</section>`;
  }
  /** People are blurred first, where the owner wants it: a manager or the owner lifts it for themself, with a reason. */
  function blurHtml(c: string): string {
    const until = CAMS.clearUntil(me(), c); if (until === null) return ""; if (until) return `<p role="status">${esc(t("cv_y_clear", { time: clock(until) }))}</p>`;
    return `<section class="card" aria-labelledby="c_y"><h3 id="c_y">${esc(t("cv_y_on"))}</h3>${!boss() ? `<p class="sub">${esc(t("fd_ask_manager"))}</p>` : F.ask === "clearly" ? `${error("clearly", "cClear")}${field("cClear", "clear_why", "cv_y_why", t("cv_j_title_hint"), F.clear_why)}<div class="acts">${btn("clearly", "cv_y_show", true)}${btn("ask:", "cancel")}</div>` : `<div class="acts">${btn("ask:clearly", "cv_y_show")}</div>`}</section>`;
  }
  /** Who saw people clearly on this site in the last day, and why: a manager and the owner read each other's reasons. */
  const liftedHtml = (site: string): string => CAMS.lifted.filter((x) => CAMS.camera(x.camera)?.site === site && x.t > now() - 24 * H).slice(-6).reverse().map((x) => `<div class="row"><div><strong>${esc(NAME[x.who] ?? "")}</strong><span class="sub">${facts(clock(x.t), camName(x.camera), t("cv_y_show"))}</span><span><bdi>${esc(x.why)}</bdi></span></div></div>`).join("");
  /** What each version of the recognition said, and how often people agreed. */
  /** One problem of one camera, in words. */
  function badWord(camera: string, what: CvProblem): string {
    const c = CAMS.camera(camera)!; if (what === "weak_password") return t("cv_e_weak"); if (what === "old_software") return t("cv_e_old"); if (what === "signature") return signWord(camera); return cvBad(L, c.at.state, c.at.t);
  }
  function signWord(camera: string): string {
    const s = CAMS.signature(camera), time = when(s.at);
    return s.state === "changed" ? t("cv_sg_changed", { time }) : s.signer === "other" ? t("cv_sg_other") : s.state === "stopped" ? t("cv_sg_stopped") : s.state === "missing" ? t("cv_sg_missing", { time }) : t("cv_sg_right");
  }
  /** The cameras that sign their own video: does it fit, and does somebody stand behind the certificate. */
  function signedHtml(site: string): string {
    const list = CAMS.cameras.filter((c) => c.site === site && c.signer); if (!list.length) return "";
    return `<section class="card" aria-labelledby="c_sg"><h3 id="c_sg">${esc(t("cv_sg_t"))}</h3><p class="sub">${esc(t("cv_sg_how"))}</p>${list.map((c) => { const s = CAMS.signature(c.id), code = c.signer!.certificate.match(/.{4}/g)!.join(" "), ask = s.signer === "unknown" || s.signer === "other";
      return `<div class="row"><div><strong>${esc(camName(c.id))}</strong><span>${s.state === "right" && s.signer !== "other" ? icon("ui-check") : icon("ui-warning")} ${esc(signWord(c.id))}</span>${ask ? `<span class="sub">${esc(t("cv_sg_unknown"))}</span><code class="cv-code" dir="ltr">${esc(code)}</code>` : `<span class="sub">${esc(s.signer === "you" ? t("cv_sg_you") : t("cv_sg_maker", { name: c.signer!.maker }))}</span>`}</div>${ask && boss() ? btn(`signer:${c.id}`, "cv_sg_trust") : ""}</div>`; }).join("")}</section>`;
  }
  function aiHtml(site: string): string {
    const r = A.aiRecord(site, now() - 30 * 24 * H, now() + 1, me()); if (!r?.totals.length) return "";
    return `<section class="card" aria-labelledby="c_ai"><h3 id="c_ai">${esc(t("cv_i_title"))}</h3><p class="sub">${esc(t("cv_i_how"))}</p>${r.totals.map((x) => `<div class="row"><div><strong><bdi>${esc(x.by)}</bdi></strong><span class="sub">${esc(t("cv_i_line", { n: num(x.right), m: num(x.wrong), k: num(x.open) }))}</span></div></div>`).join("")}</section>`;
  }
  /** Which cameras blur people first, on the site's page. */
  /** Somebody going over a wall or a fence; on trial until it is measured. */
  function climbHtml(site: string): string {
    const tried = A.tried.filter((x) => x.climbs && CAMS.camera(x.camera)?.site === site).length;
    return `<section class="card" aria-labelledby="c_cl"><h3 id="c_cl">${esc(t("cv_fg_climb"))}</h3><p>${esc(t("cv_ly_trial", { n: num(tried) }))}</p>${CAMS.cameras.filter((c) => c.site === site).map((c) => `<div class="row"><div><strong>${esc(camName(c.id))}</strong><span class="sub">${esc(t(A.climbing[c.id] ? "cv_x_is_on" : "cv_x_is_off"))}</span></div><button class="secondary" data-act="climb:${c.id}" aria-label="${esc(`${t(A.climbing[c.id] ? "cv_x_off" : "cv_x_on")}: ${camName(c.id)}`)}">${esc(t(A.climbing[c.id] ? "cv_x_off" : "cv_x_on"))}</button></div>`).join("")}</section>`;
  }
  /** Somebody lying still, camera by camera; on trial until it is measured. */
  function lyingHtml(site: string): string {
    if (!boss()) return ""; const tried = A.tried.filter((x) => x.lies && CAMS.camera(x.camera)?.site === site).length;
    return `<section class="card" aria-labelledby="c_ly"><h3 id="c_ly">${esc(t("cv_ly_t"))}</h3><p class="sub">${esc(t("cv_ly_how", { n: num(EYES_LYING.still_s) }))}</p><p>${esc(t("cv_ly_trial", { n: num(tried) }))}</p>${CAMS.cameras.filter((c) => c.site === site).map((c) => `<div class="row"><div><strong>${esc(camName(c.id))}</strong><span class="sub">${esc(t(A.lying[c.id] ? "cv_x_is_on" : "cv_x_is_off"))}</span></div>${btn(`lying:${c.id}`, A.lying[c.id] ? "cv_x_off" : "cv_x_on")}</div>`).join("")}</section>`;
  }
  function blursHtml(site: string): string {
    return boss() ? `<section class="card" aria-labelledby="c_yb"><h3 id="c_yb">${esc(t("cv_y_title"))}</h3>${CAMS.cameras.filter((c) => c.site === site).map((c) => `<div class="row"><div><strong>${esc(camName(c.id))}</strong><span class="sub">${esc(t(c.blur ? "cv_x_is_on" : "cv_x_is_off"))}</span></div>${F.ask === `blur:${c.id}` ? "" : btn(c.blur ? `ask:blur:${c.id}` : `blur:${c.id}`, c.blur ? "cv_x_off" : "cv_x_on")}</div>${F.ask === `blur:${c.id}` ? `${error("blur", "cBlur")}${field("cBlur", "clear_why", "cv_plate_why", t("cv_j_title_hint"), F.clear_why)}<div class="acts">${btn(`blur:${c.id}`, "cv_x_off", true)}${btn("ask:", "cancel")}</div>` : ""}`).join("")}${liftedHtml(site)}</section>` : "";
  }
  /** Speaking there, a siren and lights: only what this camera has, each with its way to stop. */
  function toolsHtml(c: string): string {
    const cam = CAMS.camera(c)!; if (!cam.tools.length || F.at || cam.at.state === "offline") return "";
    const line = (k: CmTool): string => { const u = Q.used(c, k), mine = u && (k !== "talk" || u.who === me()), w = TOOL[k]; return `${u ? `<p role="status">${esc(k === "talk" ? (mine ? t("cv_t_talking") : t("cv_t_busy", { name: NAME[u.who] ?? "" })) : t(w.on, { time: clock(u.until) }))}</p>` : ""}${!u ? btn(`tool:${k}`, w.go) : mine ? btn(`quiet:${k}`, w.off, true) : ""}`; };
    return `<section class="card" aria-labelledby="c_t"><h3 id="c_t">${esc(t("cv_t_title"))}</h3>${F.where === "silent" ? noticeHtml(t, { level: "info", text: F.msg }) : error("tool", "c_t")}<div class="cv-tools">${cam.tools.map(line).join("")}</div></section>`;
  }
  const TOOL = { talk: { go: "cv_t_talk", on: "cv_t_talking", off: "cv_t_talk_off" }, siren: { go: "cv_t_siren", on: "cv_t_siren_on", off: "cv_t_siren_off" }, light: { go: "cv_t_light", on: "cv_t_light_on", off: "cv_t_light_off" } } as const;
  function useTool(k: CmTool): void {
    const r = Q.use(S.camera, k, me()); if (r.ok) return;
    if (r.why === "silent" && !(h.here?.() ?? false)) tell("silent", "cv_t_silent", "fd_ask_manager"); else if (r.why === "in_use") F.moved = ""; else tell("tool", "ga_p_not_done", "fd_ask_manager");
  }
  const MOVE = { left: "cv_left", right: "cv_right", up: "cv_up", down: "cv_down", near: "cv_near", far: "cv_far" } as const;
  const COLOUR = { black: "cv_c_black", blue: "cv_c_blue", green: "cv_c_green", grey: "cv_c_grey", red: "cv_c_red", white: "cv_c_white", yellow: "cv_c_yellow" } as const;
  const found = (s: CwSeen, extra = ""): string => `<div class="cv-hit"><button type="button" class="cv-tile" data-act="show:${s.id}">${camPictureHtml(L, picture(s.camera, s.from + 5))}</button><div><strong>${esc(cvWhat(L, s.kind))}</strong><span class="sub">${facts(camName(s.camera), when(s.from), s.colour ? t(COLOUR[s.colour as keyof typeof COLOUR]) : "")}</span>${extra}<div class="acts">${btn(`next:${s.id}`, "cv_next")}${s.look ? btn(`alike:${s.id}`, "cv_l_alike") : ""}${btn(`follow:${s.id}`, "cv_j_follow")}</div></div></div>`;
  /** What was understood, in the person's own language, before what was found. */
  const SUB = { car: "ga_c_car", van: "ga_c_van", truck: "ga_c_truck", bus: "ga_c_bus", motorcycle: "cv_q_moto" } as const;
  /** A time of the day (minutes after midnight) as the place's own clock writes it. */
  const minute = (m: number): string => { const off = ahead(now()); return clock(Math.floor((now() + off) / 86_400) * 86_400 + m * 60 - off); };
  function said(q: CkQuery): string {
    const thing = (x: CkThing): string => [x.sub ? t(SUB[x.sub]) : x.kind ? cvWhat(L, x.kind) : "", x.colour ? t(COLOUR[x.colour as keyof typeof COLOUR]) : ""].filter(Boolean).join(", ");
    return [...q.any.map(thing), ...q.not.map((x) => t("cv_q_no", { what: thing(x) })), q.day === "today" ? t("cv_q_today") : q.day ? t("cv_q_yesterday") : "", q.night ? t("cv_q_night") : "", q.after === null ? "" : t("cv_q_after", { time: minute(q.after) }), q.before === null ? "" : t("cv_q_before", { time: minute(q.before) })].filter(Boolean).join(" · ");
  }
  const K = camCaseDesk({ t, esc, icon, num, clock, when, now, me, boss, owner: () => h.role() === "owner", name: (id) => NAME[id] ?? "", staff: h.staff, lang: () => h.lang?.() ?? "en", cam: camName, what: (s) => cvWhat(L, s.kind), colour: (s) => (s.colour ? t(COLOUR[s.colour as keyof typeof COLOUR]) : ""), picture: (s) => camPictureHtml(L, picture(s.camera, s.from + 5)), said, hours: minute,
    btn, field, choose, facts, F, tell: (a, w, x) => tell(a, w, x), no: (a, r) => no(a, r), error, at: () => (S.view === "cases" ? S.camera : ""), open: (id) => { S.view = "cases"; S.camera = id; }, W: () => ({ watch: Q, cases: WORKS.cases, own: WORKS.own }) });
  const FG = camFigures({ t, esc, num, clock, day: (x) => h.date(x * 1000), now, me, boss, cam: camName, btn, field, choose, error, tell: (a, w, x) => tell(a, w, x), no: (a, r) => no(a, r), done: (x) => { F.done = x; }, camera: () => S.camera, at: () => F.at, go: (x) => early(x), look: (id, x) => look(id, x), line: (id) => { look(id); SET.act("open", "", ""); SET.input("st_kind", "line"); }, W: () => ({ cams: CAMS, alarms: A, watch: Q }) });
  const SET = camSettings({ till: (id, area) => FG.figures.setTill(id, area, me()), sells: (id) => Q.sales.some((x) => x.camera === id), t, esc, num, clock, when, now, me, boss, owner: () => h.role() === "owner", name: (id) => NAME[id] ?? "", staff: h.staff, cam: camName, hours: minute, btn, field, choose, facts, error, tell: (a, w, x) => tell(a, w, x), no: (a, r) => no(a, r), done: (x) => { F.done = x; }, alarm: (a) => cvAlarm(L, a.kind),
    camera: () => S.camera, leave: () => { S.view = "cameras"; S.camera = ""; PL.shut(); }, W: () => ({ cams: CAMS, alarms: A, watch: Q, own: WORKS.own }) });
  const BD = camDrawing({ t, esc, num, locale: () => h.locale?.() ?? "en", lang: () => h.lang?.() ?? "en", me, boss, cam: camName, site: siteName, alarms: (id) => N.open(null, h.here?.() ?? false).some((a) => a.camera === id), small: () => !h.map, redraw: () => h.redraw?.(), btn, field, choose, error, tell: (a, w, x) => tell(a, w, x), no: (a, r) => no(a, r), W: () => ({ cams: CAMS }) });
  const LN = camLinkView({ t, esc, num, locale: () => h.locale?.() ?? "en", when, now, me, boss, cam: camName, alarm: (a) => cvAlarm(L, a.kind), camera: () => S.camera, code: () => linkCode(), picture: (id, at, clear2, stamp) => camPictureHtml(L, { ...picture(id, at, stamp), blur: !clear2 }), btn, field, choose, error, no: (a, r) => no(a, r), A: () => A });
  const STICK = new CamStick();
  /** The joystick presses the same buttons as the screen; true when something was done. */
  function stick(x: { axes: readonly number[]; buttons: readonly boolean[] }, ms: number): boolean {
    const r = STICK.read(x, ms), all = CAMS.cameras.filter((c) => c.site === F.site), to = r.camera ? all[r.camera - 1] : undefined; if (to) { look(to.id); return true; } if (!r.move || S.view !== "camera" || F.at || !CAMS.camera(S.camera)?.ptz) return false; act(`move:${r.move}`); return true;
  }
  function findView(): string {
    const open = Q.matches.filter((m) => m.state === "check"), more = F.next ? Q.next(F.next, me()) : [], first = Q.seen.find((s) => s.id === F.next);
    const list = FOUND ? `<section class="card" aria-labelledby="c_r"><h3 id="c_r">${esc(t("cv_found", { n: num(FOUND.length) }))}</h3>${ALIKE && FOUND.length ? `<p class="sub">${esc(t("cv_next_how"))}</p>` : ""}${FOUND.length ? FOUND.slice(0, 8).map((s) => found(s)).join("") : `<p class="sub">${esc(t("cv_nothing"))}</p>`}</section>` : "";
    return `<h2>${esc(t("cv_find"))}</h2><section class="card" aria-labelledby="c_q"><h3 id="c_q">${esc(t("cv_q_label"))}</h3>${error("ask", "cAsk")}${field("cAsk", "ask_words", "cv_what_seen", t("cv_q_hint"), F.ask_words)}<div class="acts">${btn("ask_words", "cv_find", true)}</div>${ASKED ? `<p role="status"><strong>${esc(t("cv_q_got", { what: said(ASKED) }))}</strong></p>${ASKED.cannot.length ? `<p class="sub">${esc(t("cv_q_sure"))}</p>` : ""}` : ""}</section>${ASKED ? list : ""}${open.map((m) => { const p = Q.plates.find((x) => x.id === m.list)!, s = Q.seen.find((x) => x.camera === m.camera && x.from === m.t)!; return `${alertNoteHtml(t, { word: "please_check", text: t("cv_match", { why: p.note }), how: `${camName(m.camera)} · ${when(m.t)}` })}<div class="card">${s ? `<figure class="cv-mid">${camPictureHtml(L, picture(s.camera, s.from + 5))}</figure>` : ""}<div class="acts">${btn(`match:yes:${m.id}`, "cv_match_yes")}${btn(`match:no:${m.id}`, "cv_match_no")}</div></div>`; }).join("")}
      <section class="card" aria-labelledby="c_f"><h3 id="c_f">${esc(t("cv_what_seen"))}</h3><div class="two">${choose("cKind", "kind", "cv_kind", F.kind, CCTV_RULES.seen_kinds.map((k) => [k, cvWhat(L, k)] as const))}${choose("cCol", "colour", "cv_colour", F.colour, [["", t("cv_any")], ...Object.entries(COLOUR).map(([k, w]) => [k, t(w)] as const)])}${choose("cDays", "days", "cv_when", F.days, [["1", t("cv_day1")], ["7", t("cv_day7")], ["30", t("cv_day30")]], 'data-order="fixed" data-why="time_size"')}</div><div class="acts">${btn("find", "cv_find", true)}</div><p class="sub">${esc(t("cv_find_how"))}</p></section>
      ${first ? `<section class="card" aria-labelledby="c_n"><h3 id="c_n">${esc(t("cv_next_title"))}</h3>${more.length ? `<p class="sub">${esc(t("cv_next_how"))}</p>${more.map((x) => found(Q.seen.find((s) => s.id === x.id)!)).join("")}` : `<p class="sub">${esc(t("cv_nothing"))}</p>`}</section>` : ""}
      ${ASKED ? "" : list}
      ${boss() ? `<section class="card" aria-labelledby="c_p"><h3 id="c_p">${esc(t("cv_plate"))}</h3>${error("plate", "cPlate")}<div class="two">${field("cPlate", "plate", "cv_plate_no", "LK 204 A", F.plate)}${field("cWhy", "why", "cv_plate_why", t("cv_plate_hint"), F.why)}</div><div class="acts">${btn("plate", "cv_plate_go")}</div><p class="sub">${esc(t("cv_plate_how"))}</p>${Q.plates.map((p) => `<div class="row"><div><strong>${esc(p.note)}</strong><span class="sub">${esc(t("cv_until", { date: h.date(p.until * 1000) }))}</span></div></div>`).join("")}</section>` : ""}`;
  }
  /** Still pictures, newest first, each with who saved it; a picture is blurred as it was for the person who saved it. */
  const stillsHtml = (): string => (CAMS.stills.length ? `<section class="card" aria-labelledby="c_st"><h3 id="c_st">${esc(t("cv_pl_stills"))}</h3>${[...CAMS.stills].reverse().slice(0, 12).map((s) => `<div class="cv-hit"><div data-still="${s.id}">${camPictureHtml(L, { ...picture(s.camera, s.at), blur: s.blur })}</div><div><strong>${esc(camName(s.camera))}</strong><span class="sub">${facts(when(s.at), t("cv_by", { name: NAME[s.by] ?? "" }))}</span>${error(`still:${s.id}`, "c_st")}<div class="acts">${btn(`pl:file:${s.id}`, "cv_pl_file")}</div></div></div>`).join("")}</section>` : "");
  function proofView(): string {
    if (!boss()) return `<h2>${esc(t("cv_proof"))}</h2>${noticeHtml(t, { level: "info", text: t("fd_ask_manager") })}`;
    return `<h2>${esc(t("cv_proof"))}</h2><p class="sub">${esc(t("cv_proof_how"))}</p>${F.link ? noticeHtml(t, { level: "success", text: t("cv_link", { link: F.link }) }) : ""}${!CAMS.locks.length ? `<p>${esc(t("cv_no_proof"))}</p>` : ""}${stillsHtml()}${[...CAMS.locks].reverse().map((l) => { const p = CAMS.packs.find((x) => x.reason === l.reason && x.start === l.start), shares = p ? CAMS.shares.filter((s) => s.pack === p.id && !s.stopped && now() < s.until) : [];
      return `<section class="card" aria-labelledby="k_${l.id}"><h3 id="k_${l.id}">${esc(l.reason)}</h3><p class="sub">${facts(l.cameras.map(camName).join(", "), `${when(l.start)} – ${clock(l.end)}`, t("cv_by", { name: NAME[l.by] ?? "" }))}</p><p class="sub">${esc(t("cv_kept_until", { date: h.date(l.until * 1000) }))}</p>
        ${!p ? `${error(`pack:${l.id}`, `k_${l.id}`)}<div class="acts">${btn(`pack:${l.id}`, "cv_pack", true)}</div>` : `<p>${icon("ui-check")} ${esc(t(CAMS.genuine(p) ? "cv_genuine" : "cv_changed"))}</p><p class="sub">${esc(t("cv_blurred_out"))}</p>${p.signed.right + p.signed.wrong ? `<p>${icon(p.signed.wrong ? "ui-warning" : "ui-check")} ${esc(t("cv_sg_pack", { n: num(p.signed.right), total: num(p.pieces.length) }))}</p>` : ""}${CAMS.credentials ? `<p class="sub">${esc(t("cv_sg_cc"))}</p>` : ""}${p.missing.map((m) => `<p>${esc(t("cv_gap", { from: clock(m.from), to: clock(m.to) }))}</p>`).join("")}${p.hands.map((h) => `<p class="sub">${facts(t("cv_handed", { name: h.to }), when(h.t))}</p>`).join("")}${shares.map((s) => `<div class="row"><div><strong>${esc(s.viewer)}</strong><span class="sub">${esc(t("cv_link_until", { time: when(s.until) }))} · ${esc(s.opened.length ? t("cv_ln_opened", { n: num(s.opened.length) }) : t("cv_ln_never"))}</span></div>${btn(`unshare:${s.id}`, "cv_unshare")}</div>`).join("")}
          ${F.ask === p.id ? `${error("viewer", "cViewer")}${field("cViewer", "viewer", "cv_viewer", "Kofi Mensah", F.viewer)}${choose("cHours", "hours", "cv_st_long", F.hours, CCTV_RULES.links.hours.map((n) => [String(n), lnLong(n * 60, h.locale?.() ?? "en")] as const), 'data-order="fixed" data-why="time_size"')}<div class="acts">${btn(`share:${p.id}`, "cv_share", true)}${btn("ask:", "cancel")}</div>` : `<div class="acts">${btn(`ask:${p.id}`, "cv_share")}</div>`}`}</section>`; }).join("")}`;
  }
  /** Where the person may be in the video: the ones whose clothes fit come first; choosing one only fills in the box. */
  function themHtml(request: string): string {
    const V = WORKS.visit; if (THEM.of !== `${request}:${me()}`) THEM = { of: `${request}:${me()}`, all: V ? caThem(Q, V, request, me()) : [] }; const L2 = THEM.all; if (!L2.length) return "";   // one question is one look in the log, however often it is drawn
    return `<div class="cv-them" role="group" aria-label="${esc(t("cv_v_maybe"))}"><p><strong>${esc(t("cv_v_maybe"))}</strong></p>${L2.map((x) => { const s = Q.seen.find((y) => y.id === x.id)!; return `<button type="button" class="secondary" data-act="them:${x.id}">${facts(clock(s.from), camName(s.camera), s.colour ? t(COLOUR[s.colour as keyof typeof COLOUR]) : "")}</button>`; }).join("")}<p class="sub">${esc(t("cv_next_how"))}</p></div>`;
  }
  /** Other apps and AI tools: the owner taps the cameras each may read about, and one tap shuts the door for all. */
  function doorHtml(): string {
    const D2 = WORKS.door, mine = CAMS.cameras.filter((c) => c.site === F.site); if (!D2?.apps.length || !boss()) return ""; const own = h.role() === "owner";
    return `<section class="card" aria-labelledby="c_x"><h3 id="c_x">${esc(t("cv_dr_title"))}</h3><p class="sub">${esc(t("cv_dr_how"))}</p>${D2.apps.map((a) => `<div role="group" aria-label="${esc(a.name)}"><p><strong data-names="off">${esc(a.name)}</strong></p><p class="sub"><span>${facts(a.last === null ? "" : t("cv_dr_last", { time: clock(a.last) }), a.cameras.length ? "" : t("cv_dr_none"))}</span></p><div class="acts">${mine.map((c) => { const on = a.cameras.includes(c.id); return `<button class="secondary" aria-pressed="${on}" data-act="door:${a.id}:${c.id}"${own ? "" : " disabled"}>${on ? icon("ui-check") : ""}${esc(t(c.name))}</button>`; }).join("")}</div></div>`).join("")}<div class="acts">${btn("doorshut", "cv_dr_off", false, !D2.open())}</div></section>`;
  }
  /** A manager puts the site itself or one of its cameras on the map, with the two numbers any map app gives. */
  function putHtml(site: string): string {
    if (!h.map || !boss()) return ""; const cams = CAMS.cameras.filter((c) => c.site === site), what = cams.some((c) => c.id === F.put) ? F.put : "", pick = (id: string, key: string, word: string, value: string, opts: readonly (readonly [string, string])[]): string => choose(id, key, word, value, opts, 'data-order="fixed" data-why="most_used"');
    return `<section class="card" aria-labelledby="c_mpp"><h3 id="c_mpp">${esc(t("cv_mp_put"))}</h3>${pick("cPut", "put", "cv_cameras", what, [["", siteName(site)], ...cams.map((c) => [c.id, camName(c.id)] as const)])}${error("put", "cPutAt")}${field("cPutAt", "put_at", "cv_mp_nums", "-1.2833, 36.8235", F.put_at)}${what ? pick("cPutDir", "put_dir", "cv_mp_dir", F.put_dir, ["n", "ne", "e", "se", "s", "sw", "w", "nw"].map((d, i) => [String(i * 45), t(`mp_c_${d}`)] as const)) + pick("cPutFar", "put_far", "cv_mp_far", F.put_far, [5, 10, 20, 30, 50, 100].map((m) => [String(m), new Intl.NumberFormat(h.locale?.() ?? "en", { style: "unit", unit: "meter" }).format(m)] as const)) : ""}<div class="acts">${btn("put", "save", true)}</div></section>`;
  }
  /** The signs of a place. Each says only what is so there: it is filmed, plates are read, and LynkOmni looks after it. */
  const SIGNS = h.signs ? new SignDesk(h.signs) : null;
  const noticeOf = (site: string): SnNotice | null => { const v = WORKS.visit?.sign(site); return v?.films ? { who: v.who, why: v.why, contact: v.contact } : null; };
  function signsOf(site: string): SnSign[] {
    if (!CAMS.cameras.some((c) => c.site === site)) return []; const n = noticeOf(site), page = VISIT_AT, scan = "sn_scan", lines: SnSign["lines"] = (x) => [...(n?.why ? [x.t("sn_for", { x: n.why })] : []), x.t("cv_keeps", { n: x.num(CAMS.keepDays(site)) })];
    return [{ id: "filmed", title: "cv_o_sign", picture: icon("product-cctv"), lines, page, scan }, ...(CAMS.has("plates") ? [{ id: "plates", title: "sn_plates", picture: SN_PLATE, lines, page, scan }] : []), { id: "guarded", title: "sn_guarded", picture: icon("product-cctv"), lines: (x) => [x.t("cv_o_sign")], page, scan }];
  }
  /** What the owner wrote: who films, why, and how to reach them. People may ask about the whole place until places are named one by one. */
  const writeSign = (site: string, n: SnNotice): boolean => { const was = WORKS.visit?.signs[site]; return !!WORKS.visit?.setSign(site, { ...n, places: was?.places ?? [{ id: "all", name: siteName(site), cameras: CAMS.cameras.filter((c) => c.site === site).map((c) => c.id) }] }, me()).ok; };
  function siteView(): string {
    const s = CAMS.site(F.site)!, mode = CAMS.mode(s.id), T = now(), looks = CAMS.audit(me(), T - 24 * H, T + 1), V = WORKS.visit, wrote = V?.open(s.id, me()) ?? [], asks = CAMS.requests.filter((r) => r.site === s.id && !V?.dropped(r.id)), tried = A.tried.filter((x) => CAMS.camera(x.camera)?.site === s.id);
    return `<h2>${esc(s.name)}</h2>${sitePick()}<section class="card" aria-labelledby="c_o"><h3 id="c_o">${esc(t("cv_mode"))}</h3><p class="sub">${esc(t("cv_mode_how"))}</p><div class="acts" role="group" data-order="fixed" data-why="most_used">${(["open", "closed", "away"] as const).map((m) => `<button class="secondary" aria-pressed="${mode === m}" data-act="mode:${m}">${esc(t(MODE[m]))}</button>`).join("")}</div></section>
      <section class="card" aria-labelledby="c_d"><h3 id="c_d">${esc(t("cv_recorder"))}</h3>${CAMS.recorders.filter((r) => r.site === s.id).map((r) => { const f = CAMS.forecast(r.id); return `<p>${facts(t(CAMS.quiet(r.id) ? "cv_rec_quiet" : "cv_rec_ok"), t("cv_disk", { n: num(Math.round((r.used * 100) / r.disk)) }), f.days === null ? "" : t("cv_fits", { n: num(f.days) }))}</p>`; }).join("")}${powerWord(s.id) ? `<p>${facts(t("pw_t"), powerWord(s.id))}</p>` : ""}<p class="sub">${esc(t("cv_keeps", { n: num(CAMS.keepDays(s.id)) }))}</p></section>${signedHtml(s.id)}
      ${tried.length ? `<section class="card" aria-labelledby="c_y"><h3 id="c_y">${esc(t("cv_tried_t"))}</h3><p>${esc(t("cv_tried", { n: num(tried.length) }))}</p></section>` : ""}${asks.length ? `<section class="card" aria-labelledby="c_q"><h3 id="c_q">${esc(t("cv_asks"))}</h3>${asks.map((r) => `<div class="row"><div><strong>${esc(t(r.kind === "see" ? "cv_ask_see" : "cv_ask_remove"))}</strong><span class="sub">${facts(r.cameras.map(camName).join(", "), `${when(r.start)} – ${clock(r.end)}`)}</span>${wrote.filter((x) => x.request === r.id).map((x) => `<span>${esc(t("cv_v_wore", { x: x.wear }))}</span>`).join("")}<span>${esc(r.state === "asked" ? t("cv_answer_by", { date: h.date(r.due * 1000) }) : r.answer)}</span></div>${r.state === "asked" && boss() && F.ask !== r.id ? btn(`ask:${r.id}`, "cv_answer") : ""}</div>${F.ask === r.id ? `${r.kind === "see" && wrote.some((x) => x.request === r.id) ? `<p class="sub">${esc(t("cv_v_make_how"))}</p>${themHtml(r.id)}${error("only", "cOnly")}${field("cOnly", "only", "cv_v_only", t("cv_v_only_eg"), F.only)}` : ""}${error("words", "cWords")}${field("cWords", "words", "cv_answer_words", t("cv_answer_hint"), F.words)}<div class="acts">${btn("answer:yes", "cv_say_yes", true)}${btn("answer:no", "cv_say_no")}${btn("ask:", "cancel")}</div>` : ""}`).join("")}</section>` : ""}
      ${boss() ? SIGNS?.html(signsOf(s.id), noticeOf(s.id)) ?? "" : ""}${boss() && h.fitters ? insFindHtml(h.fitters.look, h.fitters.all(), s.spot ?? null, "cameras") : ""}
      ${SET.siteHtml(s.id)}${doorHtml()}${looks ? `<section class="card" aria-labelledby="c_l"><h3 id="c_l">${esc(t("cv_looks"))}</h3>${looks.filter((x) => x.what === "looked" || x.what === "refused").slice(-6).reverse().map((x) => { const id = (x.ref.split(":")[0] === "find" ? "" : x.ref.split(":")[x.ref.startsWith("follow") ? 1 : 0]) ?? ""; return `<div class="row"><div><strong>${esc(NAME[x.by ?? ""] ?? "")}</strong><span class="sub">${facts(clock(x.t), CAMS.camera(id) ? camName(id) : t("cv_find"), x.what === "refused" ? t("cv_refused") : "")}</span></div></div>`; }).join("") || `<p class="sub">${esc(t("ga_none"))}</p>`}</section>` : ""}${K.ownHtml(s.id)}${lyingHtml(s.id)}${climbHtml(s.id)}${blursHtml(s.id)}${putHtml(s.id)}${aiHtml(s.id)}<div class="acts">${outHtml()}</div>`;
  }

  const tell = (at: string, word: string, how: string): void => { F.where = at; F.msg = t(word); F.how = t(how); };
  /** Why something was not done, said beside the box it is about. */
  function no(where: string, r: CmRes): void {
    const w: Record<string, readonly [string, string]> = { reason_missing: ["ga_need_reason", "ga_need_how"], name_missing: ["cv_need_name", "ga_need_how"], plate: ["cv_need_plate", "ga_need_how"], already: ["cv_plate_there", "cv_plate_there_how"], nothing_recorded: ["cv_no_video", "cv_no_video_how"], place: ["cv_mp_bad", "ga_need_how"], far: ["cv_mp_off", "ga_need_how"], video_changed: ["cv_changed", "fd_ask_manager"], needs_second: ["cv_j_second", "ga_need_how"], never_here: ["cv_r_never", "cv_r_never_how"], times: ["cv_st_bad", "ga_need_how"], not_whole: ["cv_st_whole", "ga_need_how"], shape: ["cv_st_bad_area", "cv_st_bad_area_how"] };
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
  function look(id: string, at = 0): void { const r = CAMS.look(me(), id, at ? "recorded" : "live"); clear(); PL.shut(); SET.shut(); FG.shut(); LN.shut(); if (r.ok) { S.view = "camera"; S.camera = id; F.at = at; F.site = CAMS.camera(id)!.site; } else no("camera", r); }
  const linkCode = (): string => shaHex(crypto.getRandomValues(new Uint8Array(32)) as Uint8Array).slice(0, 24);
  function load(w: CamDeskWorks): void { CAMS = w.cams; A = w.alarms; Q = w.watch; N = w.answers; SCENE = w.scene; WORKS = w; K.reset(); SIGNS?.reset(); clear(); FOUND = null; ASKED = null; F.ask_words = ""; PL.shut(); PL.arranging = false; SET.reset(); FG.load(); BD.load(); LN.load(); F.done = ""; F.colour = ""; F.kind = "vehicle"; F.days = "1"; F.site = w.site; }
  /** What the live part of the screen says: a screen draws again only when that changes, so nobody loses a box they are typing in. */
/** Every rule about hours goes by the place's own clock, not by the clock of whoever looks. */
const onTime = (): void => { CAMS.offset = ahead(now()); FG.tick(); };
const live = (): string => (onTime(), JSON.stringify([N.open(null, h.here?.() ?? false).map((a) => { const s = N.state(a.id)!; return [a.id, s.state, s.call, s.again, a.times, Math.floor((now() - a.t) / 60)]; }), CAMS.cameras.map((c) => [c.at.state, CAMS.clearUntil(me(), c.id), ...c.tools.map((k) => !!Q.used(c.id, k))]), Object.keys(A.evacuating).filter((k) => A.evacuating[k]), Math.floor(now() / 60), S.view === "cases" ? K.live() : 0, S.view === "camera" ? F.at : S.view === "cameras" && PL.arrange(me()).turn ? Math.floor(now() / CamPlay.turnS) : 0, SET.live(), LN.live(), FG.live(S.view === "camera" ? S.camera : "")]));
  /** Do what a button says; true when it was one of the desk's. */
  function act(a: string): boolean {
    const [k = "", v = "", x = ""] = a.split(":");
    F.done = ""; F.msg = ""; F.how = ""; F.where = "";
    if (alertAct(a)) return true;
    if (k === "sn") return !!SIGNS && boss() && SIGNS.act(a, signsOf(F.site), noticeOf(F.site), (n) => writeSign(F.site, n));
    if (k === "pl") playAct(v, x);
    else if (k === "fg") FG.act(v, x, F.site); else if (k === "bd") BD.act(v, x, F.site); else if (k === "ln") LN.act(v, x);
    else if (k === "st") { if (v === "look") { const q = A.alarms.find((y) => y.id === x); if (q?.camera) look(q.camera, q.t); } else if (["in", "out", "up", "end", "give"].includes(v)) SET.siteAct(v, x, F.site); else SET.act(v, x, a.split(":")[3] ?? ""); }
    else if (k === "view") { clear(); S.view = v; S.camera = ""; PL.shut(); FG.shut(); BD.shut(); }
    else if (k === "was" && OPEN) OPEN = { ...OPEN, what: "done", outcome: v as CnOutcome };
    else if (k === "camera") look(v);
    else if (k === "alarm") { const al = A.alarms.find((q) => q.id === v); if (al?.camera) { N.step(v, "seen", me()); look(al.camera); } }
    else if (k === "show") { const s = Q.seen.find((q) => q.id === v); if (s) look(s.camera, s.from + 5); }
    else if (k === "live") F.at = 0;
    else if (k === "put") { const at = tmPlace(F.put_at), r = F.put ? CAMS.placeCamera(F.put, { at, dir: Number(F.put_dir), reach_m: Number(F.put_far) }, me()) : CAMS.placeSite(F.site, at, me()); if (r.ok) { F.put_at = ""; S.view = "now"; } else no("put", r); }
    else if (k === "ask") { const at = F.at; clear(); F.at = at; F.ask = x ? `${v}:${x}` : v; }
    else if (k === "follow") { if (K.follow(v)) { F.at = 0; clear(); } }
    else if (K.act(k, v, x, F.site)) { /* cases and own alerts */ }
    else if (k === "clearly") { const at = F.at, r = CAMS.clearly(S.camera, F.clear_why, me()); if (r.ok) { clear(); F.at = at; } else no("clearly", r); }
    else if (k === "climb") A.setClimbing(v, !A.climbing[v], me());
    else if (k === "lying") A.setLying(v, !A.lying[v], me());
    else if (k === "blur") { const c = CAMS.camera(v), r = c ? CAMS.setBlur(v, !c.blur, F.clear_why, me()) : null; if (r?.ok) clear(); else if (r) no("blur", r); }
    else if (k === "move") { const r = Q.move(S.camera, me(), N.open(null, h.here?.() ?? false).some((q) => q.camera === S.camera)); F.moved = r.ok ? v : ""; if (r.ok) FG.moved(S.camera, v); }
    else if (k === "tool") { const id = S.camera; if (v === "talk" && h.microphone) void h.microphone().then((ok) => { if (S.camera === id) { if (ok) useTool("talk"); else tell("tool", "cv_t_mic", "fd_ask_manager"); h.redraw?.(); } }); else useTool(v as CmTool); }
    else if (k === "quiet") Q.off(S.camera, v as CmTool, me());
    else if (k === "signer") { const c = CAMS.camera(v)!, r = CAMS.trustSigner(v, c.signer!.certificate, me()); clear(); if (r.ok) F.done = t("cv_sg_you"); else no("camera", r); }
    else if (k === "panic") { const site = F.site; A.panic(site, me()); clear(); S.view = "now"; F.done = t("cv_p_on"); }
    else if (k === "keep") { const at = F.at || now(), r = CAMS.lock({ cameras: [S.camera], start: at - 300, end: Math.min(at + 300, now()), days: 90, reason: F.reason }, me()); if (r.ok) { const was = F.at; clear(); F.at = was; F.done = t("cv_kept"); } else no("reason", r); }
    else if (k === "ask_words") {
      const r = Q.ask(F.ask_words, h.lang?.() ?? "en", me()); FOUND = null; ASKED = null; ALIKE = ""; F.next = "";
      if (!r) tell("ask", "ga_p_not_done", "fd_ask_manager"); else if (ckEmpty(r.q)) tell("ask", "cv_q_none", "cv_q_none_how"); else { ASKED = r.q; FOUND = r.found; }
    }
    else if (k === "find") { ASKED = null; ALIKE = ""; FOUND = Q.find({ kind: F.kind, ...(F.colour ? { colour: F.colour } : {}), from: now() - Number(F.days) * 24 * H, until: now() + 1 }, me()); F.next = ""; }
    else if (k === "alike") { ASKED = null; F.next = ""; ALIKE = v; FOUND = (Q.alike(v, me()) ?? []).map((x) => Q.seen.find((s) => s.id === x.id)!); }
    else if (k === "next") { F.next = v; FOUND = null; ASKED = null; }
    else if (k === "match") Q.settle(x, v === "yes", me());
    else if (k === "plate") { const r = Q.lookOut({ plate: F.plate, note: F.why, until: now() + 30 * 24 * H }, me()); if (r.ok) { clear(); F.done = t("cv_plate_done"); } else no("plate", r); }
    else if (k === "pack") { const l = CAMS.locks.find((q) => q.id === v)!, r = CAMS.pack({ cameras: l.cameras, start: l.start, end: l.end, reason: l.reason }, me()); if (r.ok) F.done = t("cv_packed"); else no(`pack:${v}`, r); }
    else if (k === "share") { const c = linkCode(), r = CAMS.share(v, F.viewer, Number(F.hours), c, me()); if (r.ok) { clear(); F.link = `share.lynkomni.com/cctv#${c}`; } else no("viewer", r); }
    else if (k === "unshare") CAMS.stopShare(v, me());
    else if (k === "site") { clear(); SIGNS?.reset(); F.site = v; S.view = "site"; }
    else if (k === "them") { const s = Q.seen.find((y) => y.id === v); if (s && THEM.all.some((y) => y.id === v)) F.only = [clock(s.from), camName(s.camera), s.colour ? t(COLOUR[s.colour as keyof typeof COLOUR]) : ""].filter(Boolean).join(" · "); }
    else if (k === "door") WORKS.door?.choose(v, x, h.role());
    else if (k === "doorshut") WORKS.door?.shut(h.role());
    else if (k === "mode") CAMS.setMode(F.site, v as "open" | "closed" | "away", me());
    else if (k === "answer") {
      const V = WORKS.visit, q = CAMS.requests.find((x) => x.id === F.ask), theirs = !!q && !!V?.asks.some((x) => x.request === q.id); let r: CmRes;
      if (theirs && v === "yes" && q!.kind === "see") {
        if (!F.only.trim()) { tell("only", "cv_v_e_only", "ga_need_how"); return true; } if (!F.words.trim()) { no("words", { ok: false, why: "reason_missing" }); return true; }
        const p = CAMS.pack({ cameras: q!.cameras, start: q!.start, end: q!.end, reason: t("cv_ask_see"), only: F.only }, me()); r = p.ok ? V!.give(q!.id, p.id!, F.words, me()) : p;
      } else r = theirs ? V!.reply(F.ask, v === "yes", F.words, me()) : CAMS.answer(F.ask, v === "yes", F.words, me()); if (r.ok) clear(); else no("words", r);
    }
    else if (k === "out") { A.evacuate(F.site, me()); F.ask = ""; }
    else if (k === "clear") A.allClear(F.site, me());
    else return false;
    return true;
  }
  /** A box typed in or a choice made; true when the screen must be drawn again. */
  function input(f: string, v: string): boolean {
    if (f.startsWith("sn:")) return SIGNS?.input(f, v) ?? false;
    if (f === "at") { F.msg = ""; F.where = ""; early(now() - Number(v) < 90 ? 0 : Number(v)); return true; }
    if (f.startsWith("st_")) return SET.input(f, v); if (f.startsWith("bd_")) return BD.input(f, v, F.site); if (f.startsWith("ln_")) { LN.input(f, v); return false; } if (f.startsWith("fg_")) { FG.input(f, v); return false; } if (f === "pl_time") { F.pl_time = v; return false; } if (f === "pl_row") { PL.arrange(me()).row = Number(v) || 0; return true; }
    if (f === "al_text" && OPEN) OPEN.text = v; else if (f === "reason" || f === "clear_why" || f === "viewer" || f === "words" || f === "only" || f === "ask_words" || f === "plate" || f === "why") F[f] = v;
    else if (f === "site" || f === "colour" || f === "days" || f === "hours") { F[f] = v; if (f === "site") SIGNS?.reset(); return f === "site"; } else if (f === "kind") F.kind = v as CaSeen; else if (/^(case|own)_/.test(f) && f in F) (F as Record<string, string | number>)[f] = v;
    return false;
  }
  const view = (v: string): string => { const done = F.done ? noticeHtml(t, { level: "success", text: F.done }) : ""; return done + (v === "camera" ? cameraView() : v === "now" ? nowView() : v === "cameras" ? camerasView() : v === "figures" ? `<h2>${esc(t("cv_fg_t"))}</h2>${sitePick()}${FG.siteHtml(F.site)}` : v === "find" ? findView() : v === "cases" ? K.view() : v === "proof" ? proofView() : siteView()); };
  return { F, PL, stick, file: (what: string, f: File): void => { BD.file(what, f, F.site); }, drawSample: (cam: Record<string, string>): void => { camDrawSample(BD.drawing, F.site, cam, t); }, drawNone: (): void => { delete BD.drawing.at[F.site]; }, openLink: (): void => { const l = LN.links.running()[0]; if (l) l.opened.push(now()); }, figuresKeep: (c: string, name: string): void => { FG.figures.keepView(c, name, me()); }, signShow: (k: string): void => { SIGNS?.show(k, (a) => { act(a); }); }, load, live, act, input, view, look, clear, stage: K.stage, alertsHtml, outHtml, picture, camName, siteName, boss, btn, field, error, facts, choose, tell, no, forget: (): void => { clear(); FOUND = null; ASKED = null; F.ask_words = ""; F.done = ""; PL.shut(); PL.arranging = false; SET.reset(); FG.load(); BD.shut(); LN.shut(); } };
}
