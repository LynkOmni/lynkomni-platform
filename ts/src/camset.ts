/** What an owner sets on LynkCCTV after a camera hangs (CCTV UPDATE 89; claude/lynkomni-options-lynkcctv.md piece 2): areas and lines that call
 *  somebody, their hours, covered parts, the camera's name, place, quality and turning, a note, starting it again, its light, taking it
 *  down; who is told and in which order, who may see which camera and until when, old alarms, and a place where somebody should be. Every
 *  rule stays in ts/src/camlive.ts, camalarmlive.ts and camownlive.ts. Words in web/cctv (cv_st_). */
import { CCTV_RULES } from "./cctv.generated.js";
import { cvDaysOnDisk, cvBytesADay, cvInside, cvUnturn, type CvPoint } from "./cctv.js";
import type { CmMode, CmRes, LiveCameras } from "./camlive.js";
import type { CaAlarm, CaZone, CaZoneKind, LiveCameraAlarms } from "./camalarmlive.js";
import type { LiveCameraWatch } from "./camwatchlive.js";
import type { LiveOwnAlerts } from "./camownlive.js";

const ST_QUALITY = { low: "cv_q_low", mid: "cv_q_mid", high: "cv_q_high" } as const;
export const ST_COLS = 8, ST_ROWS = 6;
const ST_FULL = CCTV_RULES.frame, ST_KBPS = CCTV_RULES.quality.kbps, ST_MOVING_BP = 4_000, ST_DAY = 86_400;
const ST_KIND: Record<CaZoneKind, string> = { intrusion: "cv_a_intrusion", line: "cv_a_line", loiter: "cv_a_loiter", left: "cv_a_left", crowd: "cv_a_crowd", motion: "cv_a_motion" };
const ST_MODE: Record<CmMode, string> = { open: "cv_open", closed: "cv_closed", away: "cv_away" };
/** The corners of a tapped square: two of them make an area, or the middle of each makes a line. */
export function stShape(a: number, b: number, line: boolean): CvPoint[] {
  const w = ST_FULL / ST_COLS, h = ST_FULL / ST_ROWS, x = (i: number): number => i % ST_COLS, y = (i: number): number => Math.floor(i / ST_COLS), k = Math.round;
  if (line) return [a, b].map((i): CvPoint => [k((x(i) + 0.5) * w), k((y(i) + 0.5) * h)]);
  const x0 = k(Math.min(x(a), x(b)) * w), y0 = k(Math.min(y(a), y(b)) * h), x1 = k((Math.max(x(a), x(b)) + 1) * w), y1 = k((Math.max(y(a), y(b)) + 1) * h); return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}
export interface StHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number) => string; clock: (s: number) => string; when: (s: number) => string; now: () => number; me: () => string; boss: () => boolean; owner: () => boolean; name: (who: string) => string; staff: () => readonly { id: string; name: string }[]; cam: (id: string) => string; hours: (minute: number) => string;
  btn: (a: string, word: string, main?: boolean, off?: boolean) => string; field: (id: string, key: string, word: string, hint: string, value: string, mode?: string) => string; choose: (id: string, key: string, word: string, value: string, opts: readonly (readonly [string, string])[], order?: string) => string; facts: (...l: string[]) => string; error: (at: string, id: string) => string; tell: (at: string, word: string, how: string) => void; no: (at: string, r: CmRes) => void; done: (text: string) => void;
  alarm: (a: CaAlarm) => string; /** Where staff stand at this till. */ till: (camera: string, area: readonly CvPoint[] | null) => CmRes; /** The till's sales come with this camera. */ sells: (camera: string) => boolean; camera: () => string; leave: () => void; W: () => { cams: LiveCameras; alarms: LiveCameraAlarms; watch: LiveCameraWatch; own: LiveOwnAlerts };
}
type StDraw = { what: CaZoneKind | "cover" | "till"; first: number | null };
const ST_FIX = 'data-order="fixed" data-why="most_used"', ST_SIZE = 'data-order="fixed" data-why="time_size"';

export function camSettings(h: StHost) {
  const { t, esc, btn, field, choose, facts, num } = h;
  let open = false, draw: StDraw | null = null, kind: CaZoneKind = "intrusion", ask = "", editing = "", old = false;
  const F: Record<string, string> = {}, blank = (): void => { for (const k of Object.keys(F)) delete F[k]; };
  const press = (a: string, words: string, on: boolean, name = ""): string => `<button class="secondary" aria-pressed="${on}" data-act="${a}"${name ? ` aria-label="${esc(name)}"` : ""}>${esc(words)}</button>`;
  const group = (word: string, inside: string): string => `<div class="acts" role="group" aria-label="${esc(t(word))}" ${ST_FIX}>${inside}</div>`;
  const card = (id: string, word: string, inside: string): string => `<section class="card" aria-labelledby="${id}"><h3 id="${id}">${esc(t(word))}</h3>${inside}</section>`;
  const hhmm = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`, halves = (): [string, string][] => [["", "–"], ...Array.from({ length: 48 }, (_, i): [string, string] => [hhmm(i * 30), h.hours(i * 30)])];
  const back = (v: string): number => Number(v.slice(0, 2)) * 60 + Number(v.slice(3));
  /** How often an area would have called in the last seven days, from what was already seen there. */
  function would(z: CaZone): number { const w = h.W(), from = h.now() - 7 * ST_DAY; return w.watch.seen.filter((s) => s.camera === z.camera && s.from >= from && z.looks_for.includes(s.kind) && (z.kind === "line" ? false : cvInside(z.points, s.at))).length; }

  function areasHtml(c: string): string {
    const A = h.W().alarms, mine = A.zones.filter((z) => z.camera === c);
    return card("st_a", "cv_st_areas", `${h.error("area", "st_a")}${mine.length ? mine.map((z, i) => `<div class="cv-line"><p><strong>${esc(num(i + 1))}. ${esc(t(ST_KIND[z.kind]))}</strong> <span class="sub">${facts(t(z.on ? "cv_x_is_on" : "cv_x_is_off"), z.modes.map((m) => t(ST_MODE[m])).join(", "), z.between ? `${h.hours(z.between[0])} – ${h.hours(z.between[1])}` : "", z.min_s ? t("cv_st_secs", { n: num(z.min_s) }) : "", z.most ? t("cv_st_people", { n: num(z.most) }) : "", z.kind === "line" ? "" : t("cv_x_would", { n: num(would(z)) }))}</span></p>
      <div class="acts">${btn(`st:on:${z.id}`, z.on ? "cv_x_off" : "cv_x_on")}${press(`st:edit:${z.id}`, t("cv_st_when"), editing === z.id)}${btn(`st:zone_out:${z.id}`, "cv_x_remove")}</div>${editing === z.id ? `<div class="card" role="group" aria-label="${esc(t("cv_st_when"))}">${h.error("when", "stFrom")}<p>${esc(t("cv_st_place_is"))}</p>${group("cv_st_place_is", (["open", "closed", "away"] as const).map((m) => press(`st:mode:${m}`, t(ST_MODE[m]), z.modes.includes(m))).join(""))}<div class="two">${choose("stFrom", "st_from", "cv_st_from", F["from"] ?? (z.between ? hhmm(z.between[0]) : ""), halves(), ST_SIZE)}${choose("stTo", "st_to", "cv_st_to", F["to"] ?? (z.between ? hhmm(z.between[1]) : ""), halves(), ST_SIZE)}</div><div class="acts">${btn("st:hours", "cv_j_save", true)}</div></div>` : ""}</div>`).join("") : `<p class="sub">${esc(t("ga_none"))}</p>`}
      ${draw && draw.what !== "cover" && draw.what !== "till" ? `<p role="status"><strong>${esc(t(draw.first === null ? (kind === "line" ? "cv_st_tap_line" : "cv_st_tap") : "cv_st_tap_2"))}</strong></p><div class="acts">${btn("st:stop", "cancel")}</div>` : `${choose("stKind", "st_kind", "cv_st_calls", kind, CCTV_RULES.zones.map((k) => [k, t(ST_KIND[k])] as const))}${kind === "loiter" || kind === "left" ? field("stMin", "st_min", "cv_st_min", "120", F["min"] ?? "", "numeric") : kind === "crowd" ? field("stMost", "st_most", "cv_st_most", "20", F["most"] ?? "", "numeric") + field("stMin", "st_min", "cv_st_min", "0", F["min"] ?? "", "numeric") : ""}<div class="acts">${btn("st:draw", "cv_st_add", true)}</div>`}`);
  }
  /** Where staff stand at a till: without it a return with nobody there cannot be told from one with somebody. */
  const tillHtml = (c: string): string => !h.sells(c) ? "" : card("st_t", "cv_fg_staff", `<p class="sub">${esc(t("cv_fg_staff_how"))}</p>${draw?.what === "till" ? `<p role="status"><strong>${esc(t(draw.first === null ? "cv_st_tap" : "cv_st_tap_2"))}</strong></p><div class="acts">${btn("st:stop", "cancel")}</div>` : `<div class="acts">${btn("st:till", "cv_st_add", true)}</div>`}`);
  function coversHtml(c: string): string {
    const cam = h.W().cams.camera(c)!;
    return card("st_c", "cv_st_covers", `<p class="sub">${esc(t("cv_st_cover_how"))}</p>${cam.masks.map((_, i) => `<div class="row"><div><strong>${esc(t("cv_st_cover_n", { n: num(i + 1) }))}</strong></div>${ask === `cover:${i}` ? "" : btn(`st:ask:cover:${i}`, "cv_x_remove")}</div>${ask === `cover:${i}` ? `${h.error("cover", "stWhy")}${field("stWhy", "st_why", "cv_plate_why", t("cv_j_title_hint"), F["why"] ?? "")}<div class="acts">${btn(`st:cover_out:${i}`, "cv_x_remove", true)}${btn("st:ask", "cancel")}</div>` : ""}`).join("")}
      ${draw?.what === "cover" ? `<p role="status"><strong>${esc(t(draw.first === null ? "cv_st_tap" : "cv_st_tap_2"))}</strong></p><div class="acts">${btn("st:stop", "cancel")}</div>` : `<div class="acts">${btn("st:cover", "cv_st_cover", true)}</div>`}`);
  }
  function aboutHtml(c: string): string {
    const w = h.W().cams, cam = w.camera(c)!, kbps = Number(F["kbps"] ?? cam.kbps), bp = Number(F["bp"] ?? cam.share_bp), rec = w.recorders.find((x) => x.id === cam.recorder), days = rec ? cvDaysOnDisk(rec.disk, w.forecast(rec.id).daily - cvBytesADay(cam.kbps, 1440, cam.share_bp) + cvBytesADay(kbps, 1440, bp)) : null, place = F["place"] ?? cam.place, near = (Object.keys(ST_KBPS) as (keyof typeof ST_KBPS)[]).reduce((a, b) => (Math.abs(ST_KBPS[b] - kbps) < Math.abs(ST_KBPS[a] - kbps) ? b : a));
    return card("st_b", "cv_o_set", `${h.error("about", "stName")}${field("stName", "st_name", "cv_r_name", t("cv_s_yard"), F["name"] ?? h.cam(c))}<p>${esc(t("cv_r_where"))}</p>${group("cv_r_where", (["public", "staff"] as const).map((p) => press(`st:set:place:${p}`, t(p === "public" ? "cv_r_public" : "cv_r_staffp"), place === p)).join(""))}
      <p>${esc(t("cv_r_quality"))}</p>${group("cv_r_quality", (["low", "mid", "high"] as const).map((q) => press(`st:set:kbps:${ST_KBPS[q]}`, t(ST_QUALITY[q]), near === q)).join(""))}<p>${esc(t("cv_st_records"))}</p>${group("cv_st_records", press("st:set:bp:10000", t("cv_st_always"), bp === 10_000) + press(`st:set:bp:${ST_MOVING_BP}`, t("cv_st_moving"), bp !== 10_000))}${days === null ? "" : `<p role="status">${esc(t("cv_r_after", { n: num(days) }))}</p>`}
      <p>${esc(t("cv_st_turn"))}</p>${group("cv_st_turn", [0, 90, 180, 270].map((d) => press(`st:set:turned:${d}`, `${num(d)}°`, Number(F["turned"] ?? cam.turned ?? 0) === d)).join(""))}${field("stNote", "st_note", "cv_st_note", t("cv_st_note_eg"), F["note"] ?? cam.note ?? "")}<div class="acts">${btn("st:save", "cv_j_save", true)}</div>`);
  }
  function deviceHtml(c: string): string {
    const w = h.W().cams, cam = w.camera(c)!, on = (cam.blinks ?? 0) > h.now();
    return card("st_d", "cv_st_device", `${cam.at.state === "not_recording" ? `<p role="status">${esc(t("cv_st_restarting"))}</p>` : ""}${on ? `<p role="status">${esc(t("cv_st_blinking", { time: h.clock(cam.blinks!) }))}</p>` : ""}${h.error("device", "st_d")}<div class="acts" ${ST_FIX}>${btn("st:blink", "cv_st_blink", false, on)}${btn("st:restart", "cv_st_restart", false, cam.at.state === "not_recording")}${ask === "down" ? "" : btn("st:ask:down", "cv_st_down")}</div>${ask === "down" ? `<div class="card" role="alertdialog" aria-labelledby="stSure"><p id="stSure"><strong>${esc(t("cv_st_down_sure"))}</strong></p><div class="acts">${btn("st:down", "cv_st_down_yes", true)}${btn("st:ask", "cancel")}</div></div>` : ""}`);
  }
  /** The settings of the camera that is open, below its picture. */
  function cameraHtml(c: string): string {
    if (!h.boss()) return ""; const go = `<div class="acts">${press("st:open", t("cv_st_title"), open)}</div>`;
    return open ? `${go}${areasHtml(c)}${coversHtml(c)}${tillHtml(c)}${aboutHtml(c)}${nobodyHtml(c)}${deviceHtml(c)}` : go;
  }
  function nobodyHtml(c: string): string {
    const n = h.W().own.nobody.find((x) => x.camera === c); return card("st_n", "cv_st_nobody", `<p class="sub">${esc(t("cv_st_nobody_how"))}</p>${h.error("nobody", "stNobody")}${n ? `<div class="row"><div><strong>${esc(t("cv_st_mins", { n: num(n.after_min) }))}</strong></div>${btn("st:nobody_off", "cv_x_off")}</div>` : `${field("stNobody", "st_nobody", "cv_st_nobody_min", "15", F["nobody"] ?? "", "numeric")}<div class="acts">${btn("st:nobody", "cv_x_on", true)}</div>`}`);
  }

  // ---- who is told, and who may see
  function orderHtml(site: string): string {
    const A = h.W().alarms, l = A.answers[site] ?? [], more = h.staff().filter((p) => !l.includes(p.id) && h.W().cams.may(p.id, "operate"));
    return card("st_o", "cv_st_order", `<p class="sub">${esc(t("cv_st_order_how"))}</p>${h.error("order", "st_o")}${l.map((p, i) => { const until = A.resting(p); return `<div class="row"><div><strong>${esc(num(i + 1))}. ${esc(h.name(p))}</strong>${until ? `<span class="sub">${esc(t("cv_st_rests", { time: h.clock(until) }))}</span>` : ""}</div><div class="acts cv-order">${i ? `<button class="secondary" data-act="st:up:${esc(p)}" aria-label="${esc(`${t("cv_pl_forward")}: ${h.name(p)}`)}">${esc(t("cv_pl_forward"))}</button>` : ""}<button class="secondary" data-act="st:out:${esc(p)}" aria-label="${esc(`${t("cv_x_remove")}: ${h.name(p)}`)}">${esc(t("cv_x_remove"))}</button></div></div>`; }).join("")}${more.length ? `<div class="acts" role="group" aria-label="${esc(t("cv_st_tell_too"))}">${more.map((p) => `<button class="secondary" data-act="st:in:${esc(p.id)}">${esc(t("cv_st_tell", { name: p.name }))}</button>`).join("")}</div>` : ""}`);
  }
  const rightsOf = (g: { live: boolean; recorded: boolean; export: boolean }): string => [g.live ? t("cv_live") : "", g.recorded ? t("cv_earlier") : "", g.export ? t("cv_st_take") : ""].filter(Boolean).join(", ");
  function accessHtml(site: string): string {
    const C = h.W().cams, T = h.now(), mine = C.cameras.filter((c) => c.site === site), on = C.grants.filter((g) => !g.ended && (g.until === null || g.until > T) && (g.cameras === null || g.cameras.some((c) => C.camera(c)?.site === site))), staff = h.staff().filter((p) => C.role(p.id) !== "owner" && p.id !== h.me()), who = F["who"] ?? staff[0]?.id ?? "", rights = (F["rights"] ?? "live").split(",").filter(Boolean);
    return card("st_w", "cv_st_access", `<p class="sub">${esc(t("cv_st_access_how"))}</p>${on.map((g) => `<div class="row"><div><strong>${esc(h.name(g.who))}</strong><span class="sub">${facts(g.cameras === null ? t("cv_st_all") : g.cameras.map(h.cam).join(", "), rightsOf(g), g.until === null ? "" : t("cv_until", { date: h.when(g.until) }))}</span></div>${g.who === h.me() ? "" : btn(`st:end:${g.id}`, "cv_st_end")}</div>`).join("")}
      ${staff.length ? `<div class="two">${choose("stWho", "st_who", "cv_viewer", who, staff.map((p) => [p.id, p.name] as const))}${choose("stWhich", "st_which", "cv_cameras", F["which"] ?? "", [["", t("cv_st_all")], ...mine.map((c) => [c.id, h.cam(c.id)] as const)], ST_FIX)}</div>${group("cv_st_access", (["live", "recorded", "export"] as const).map((r) => press(`st:right:${r}`, t(r === "live" ? "cv_live" : r === "recorded" ? "cv_earlier" : "cv_st_take"), rights.includes(r))).join(""))}${choose("stLong", "st_long", "cv_st_long", F["long"] ?? "7", [["1", t("cv_st_days", { n: num(1) })], ["7", t("cv_st_days", { n: num(7) })], ["30", t("cv_st_days", { n: num(30) })], ["0", t("cv_st_no_end")]], ST_SIZE)}${h.error("access", "stWho")}<div class="acts">${btn("st:give", "cv_st_give", true)}</div>` : ""}`);
  }
  const siteHtml = (site: string): string => (h.boss() ? orderHtml(site) + accessHtml(site) : "");

  // ---- the person's own hour of rest, and what was already answered
  function nowHtml(): string {
    const A = h.W().alarms, until = A.resting(h.me()), listed = Object.values(A.answers).some((l) => l.includes(h.me())), T = h.now(), what = F["was"] ?? "", cam = F["cam"] ?? "", days = Number(F["back"] ?? "7"), gone = A.alarms.filter((a) => a.done && a.t > T - days * ST_DAY && (!what || a.done.what === what) && (!cam || a.camera === cam)).sort((a, b) => b.t - a.t);
    return `${listed ? `<div class="card">${until ? `<p role="status">${esc(t("cv_st_rest_on", { time: h.clock(until) }))}</p>` : ""}<div class="acts">${btn(until ? "st:rest_off" : "st:rest", until ? "cv_st_rest_off" : "cv_st_rest")}</div></div>` : ""}<div class="acts">${press("st:old", t("cv_st_old"), old)}</div>${old ? card("st_h", "cv_st_old", `<div class="two">${choose("stCam", "st_cam", "cv_cameras", cam, [["", t("cv_st_all")], ...h.W().cams.cameras.map((c) => [c.id, h.cam(c.id)] as const)], ST_FIX)}${choose("stWas", "st_was", "cv_what", what, [["", "–"], ...CCTV_RULES.alarm.outcomes.map((o) => [o, t(o === "real" ? "cv_was_real" : o === "false" ? "cv_was_false" : "cv_was_test")] as const)], ST_FIX)}${choose("stBack", "st_back", "cv_when", String(days), [["1", t("cv_day1")], ["7", t("cv_day7")], ["30", t("cv_day30")]], ST_SIZE)}</div>${gone.length ? gone.slice(0, 20).map((a) => `<div class="row"><div><strong>${esc(h.alarm(a))}</strong><span class="sub">${facts(h.when(a.t), a.camera ? h.cam(a.camera) : "", t(a.done!.what === "real" ? "cv_was_real" : a.done!.what === "false" ? "cv_was_false" : "cv_was_test"), h.name(a.done!.by))}</span><span><bdi>${esc(a.done!.note)}</bdi></span></div>${a.camera ? btn(`st:look:${a.id}`, "cv_see") : ""}</div>`).join("") : `<p class="sub">${esc(t("ga_none"))}</p>`}`) : ""}`;
  }
  /** Finding a camera by its name or by its note, without accents. */
  const plain = (x: string): string => x.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
  const fits = (c: { id: string; note?: string }): boolean => { const q = plain((F["find"] ?? "").trim()); return !q || plain(`${h.cam(c.id)} ${c.note ?? ""}`).includes(q); };
  const findHtml = (): string => field("stFind", "st_find", "cv_st_find", t("cv_st_find_eg"), F["find"] ?? "");

  function tap(i: number): void {
    if (!draw) return; if (draw.first === null) { draw.first = i; return; } const w = h.W(), id = h.camera(), cam = w.cams.camera(id)!, line = draw.what === "line", pts = stShape(draw.first, i, line).map((p) => cvUnturn(p, cam.turned ?? 0));
    if (line && draw.first === i) return; const min = Number(F["min"] || "120"), most = Number(F["most"] || "20");
    const r = draw.what === "till" ? h.till(id, pts) : draw.what === "cover" ? w.cams.mask(id, pts, h.me()) : w.alarms.addZone({ camera: id, kind: draw.what, points: pts, ...(draw.what === "loiter" || draw.what === "left" ? { min_s: min } : {}), ...(draw.what === "crowd" ? { most, min_s: Number(F["min"] || "0") } : {}), ...(line ? { way: "in" as const } : {}) }, h.me()); const at = draw.what === "cover" ? "device" : "area"; draw = null; if (r.ok) { delete F["min"]; delete F["most"]; } else h.no(at, r);
  }
  function act(k: string, x: string, y: string): void {
    const w = h.W(), c = h.camera(), me = h.me(), ok = (at: string, r: CmRes): boolean => { if (!r.ok) h.no(at, r); return r.ok; };
    if (k === "open") { open = !open; draw = null; ask = ""; blank(); }
    else if (k === "tap") tap(Number(x)); else if (k === "stop") draw = null;
    else if (k === "draw") { const n = Number(kind === "crowd" ? F["most"] || "20" : F["min"] || "120"); if (!Number.isInteger(n) || n < 1 || n > 86_400) h.tell("area", "cv_st_whole", "ga_need_how"); else draw = { what: kind, first: null }; } else if (k === "cover") draw = { what: "cover", first: null }; else if (k === "till") draw = { what: "till", first: null };
    else if (k === "ask") ask = x ? `${x}${y ? `:${y}` : ""}` : "";
    else if (k === "cover_out") { if (ok("cover", w.cams.unmask(c, Number(x), F["why"] ?? "", me))) { ask = ""; delete F["why"]; } }
    else if (k === "on") { const z = w.alarms.zones.find((q) => q.id === x); if (z) ok("area", w.alarms.setZone(x, { on: !z.on }, me)); } else if (k === "zone_out") ok("area", w.alarms.removeZone(x, me));
    else if (k === "edit") { editing = editing === x ? "" : x; delete F["from"]; delete F["to"]; }
    else if (k === "mode") { const z = w.alarms.zones.find((q) => q.id === editing), m = x as CmMode; if (z) ok("when", w.alarms.setZone(z.id, { modes: z.modes.includes(m) ? z.modes.filter((q) => q !== m) : [...z.modes, m] }, me)); }
    else if (k === "hours") { const z = w.alarms.zones.find((q) => q.id === editing); if (!z) return; const a = F["from"] ?? (z.between ? hhmm(z.between[0]) : ""), b = F["to"] ?? (z.between ? hhmm(z.between[1]) : ""); if (!a !== !b) h.tell("when", "cv_st_both", "ga_need_how"); else if (ok("when", w.alarms.setZone(z.id, { between: a ? [back(a), back(b)] : null }, me))) editing = ""; }
    else if (k === "set") F[x] = y;
    else if (k === "save") { const num0 = (q: string): number | undefined => (F[q] === undefined ? undefined : Number(F[q])), name = F["name"]; if (ok("about", w.cams.setUp(c, { ...(name === undefined || name === h.cam(c) ? {} : { name }), ...(F["place"] ? { place: F["place"] as "public" | "staff" } : {}), kbps: num0("kbps"), share_bp: num0("bp"), turned: num0("turned"), note: F["note"] }, me))) { blank(); h.done(t("cv_st_saved")); } }
    else if (k === "restart") ok("device", w.cams.restart(c, me)); else if (k === "blink") ok("device", w.cams.blink(c, me));
    else if (k === "down") { if (ok("device", w.cams.takeDown(c, me))) { w.alarms.zones = w.alarms.zones.filter((z) => z.camera !== c); shut(); h.leave(); } }
    else if (k === "nobody" || k === "nobody_off") { if (ok("nobody", w.own.setNobody(c, k === "nobody" ? Number(F["nobody"] || "15") : null, me))) delete F["nobody"]; }
    else if (k === "rest" || k === "rest_off") w.alarms.rest(me, k === "rest"); else if (k === "old") old = !old;
    else if (k === "right") { const l = (F["rights"] ?? "live").split(",").filter(Boolean); F["rights"] = (l.includes(x) ? l.filter((q) => q !== x) : [...l, x]).join(","); }
  }
  /** What belongs to one site: the desk hands in which. */
  function siteAct(k: string, x: string, site: string): void {
    const w = h.W(), me = h.me(), l = w.alarms.answers[site] ?? [], i = l.indexOf(x), put = (n: string[]): void => { const r = w.alarms.setAnswers(site, n, me); if (!r.ok) { if (r.why === "last_one") h.tell("order", "cv_st_last", "cv_st_last_how"); else h.no("order", r); } };
    if (k === "in") put([...l, x]); else if (k === "out") put(l.filter((q) => q !== x)); else if (k === "up" && i > 0) { const n = [...l]; n.splice(i, 1); n.splice(i - 1, 0, x); put(n); }
    else if (k === "end") { const r = w.cams.end(x, me); if (!r.ok) h.no("access", r); }
    else if (k === "give") { const staff = h.staff().filter((p) => w.cams.role(p.id) !== "owner" && p.id !== me), rights = (F["rights"] ?? "live").split(","), days = Number(F["long"] ?? "7"), which = F["which"] ?? ""; if (!rights.filter(Boolean).length) { h.tell("access", "cv_st_what", "ga_need_how"); return; } const r = w.cams.give({ who: F["who"] ?? staff[0]?.id ?? "", ...(which ? { cameras: [which] } : {}), live: rights.includes("live"), recorded: rights.includes("recorded"), export: rights.includes("export"), ...(days ? { until: h.now() + days * ST_DAY } : {}) }, me); if (r.ok) { blank(); h.done(t("cv_st_saved")); } else h.no("access", r); }
  }
  /** Typed or chosen; true when the screen must be drawn again. */
  function input(f: string, v: string): boolean { const k = f.slice(3); if (k === "kind") { kind = v as CaZoneKind; return true; } F[k] = v; return ["cam", "was", "back", "find"].includes(k); }
  function shut(): void { open = false; draw = null; ask = ""; editing = ""; blank(); }
  return { cameraHtml, siteHtml, nowHtml, findHtml, fits, act, siteAct, input, shut, reset: (): void => { shut(); old = false; kind = "intrusion"; }, drawing: (): StDraw | null => draw, showing: (): boolean => open, live: (): unknown => { const c = h.W().cams.camera(h.camera()); return [open, c?.at.state, (c?.blinks ?? 0) > h.now(), h.W().alarms.resting(h.me()) > 0]; } };
}
