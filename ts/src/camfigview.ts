/** The counts of LynkCCTV on screen (master blueprint 89): people coming in, how many are inside, where people stand most, the till's sales
 *  beside the video, a day in one minute, and a moving camera's own views and round. Rules: ts/src/camfigures.ts. Acts fg:…; typing
 *  data-field fg_…; words cv_fg_ (web/cctv); styles web/shell/camera.css. */
import type { CmRes, LiveCameras } from "./camlive.js";
import type { LiveCameraAlarms } from "./camalarmlive.js";
import type { LiveCameraWatch } from "./camwatchlive.js";
import { CCTV_RULES } from "./cctv.generated.js";
import { FG_COLS, LiveCameraFigures } from "./camfigures.js";

export interface FgHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number) => string; clock: (s: number) => string; day: (s: number) => string; now: () => number; me: () => string; boss: () => boolean; cam: (id: string) => string;
  btn: (a: string, word: string, main?: boolean, off?: boolean) => string; field: (id: string, key: string, word: string, hint: string, value: string, mode?: string) => string; choose: (id: string, key: string, word: string, value: string, opts: readonly (readonly [string, string])[], order?: string) => string; error: (at: string, id: string) => string; tell: (at: string, word: string, how: string) => void; no: (at: string, r: CmRes) => void; done: (text: string) => void;
  /** The camera on screen, the moment shown (0 is now), and going to another moment of it. */ camera: () => string; at: () => number; go: (t: number) => void; look: (camera: string, t?: number) => void; /** Opens a camera's settings to draw its counting line. */ line: (camera: string) => void;
  W: () => { cams: LiveCameras; alarms: LiveCameraAlarms; watch: LiveCameraWatch };
}
const FG_KIND: Record<string, string> = { sale: "cv_fg_sale", refund: "cv_fg_refund", void: "cv_fg_void", drawer: "cv_fg_drawer" }, FG_STAYS = [10, 20, 30, 60] as const, FG_FIX = 'data-order="fixed" data-why="most_used"', FG_TIME = 'data-order="fixed" data-why="time_size"';

export function camFigures(h: FgHost) {
  const { t, esc, num, btn, field, choose } = h; let G = new LiveCameraFigures(h.W().watch), week = false, heat = false, film: number[] = [], frame = 0, last = 0;
  const F: Record<string, string> = {}, card = (id: string, word: string, inside: string): string => `<section class="card" aria-labelledby="${id}"><h3 id="${id}">${esc(t(word))}</h3>${inside}</section>`;
  const press = (a: string, words: string, on: boolean): string => `<button class="secondary" aria-pressed="${on}" data-act="${a}">${esc(words)}</button>`;
  const span = (): string => `<div class="acts" role="group" aria-label="${esc(t("cv_when"))}" ${FG_TIME}>${press("fg:today", t("cv_q_today"), !week)}${press("fg:week", t("cv_fg_week"), week)}</div>`;

  /** The page of counts of one place. */
  function siteHtml(site: string): string {
    const C = h.W().cams, L = G.lines(site), cams = C.cameras.filter((c) => c.site === site);
    if (!L.length) return card("fg_n", "cv_fg_none", `<p class="sub">${esc(t(h.boss() ? "cv_fg_none_how" : "fd_ask_manager"))}</p>${h.boss() ? `<div class="acts">${cams.map((c) => `<button class="secondary" data-act="fg:line:${c.id}">${esc(h.cam(c.id))}</button>`).join("")}</div>` : ""}`);
    const n = G.inside(site), most = G.limit(site), rows = week ? G.days(site) : G.hours(site, h.now()).filter((x, i, a) => x.in || x.out || i >= a.length - 1), top = Math.max(1, ...rows.map((r) => Math.max(r.in, r.out))), all = rows.reduce((a, r) => ({ in: a.in + r.in, out: a.out + r.out }), { in: 0, out: 0 });
    return `${card("fg_i", "cv_fg_inside", `<p class="cv-big-n"><strong>${esc(num(n))}</strong>${most === null ? "" : ` <span>${esc(t("cv_fg_of", { n: num(most) }))}</span>`}</p>${most !== null && n >= most ? `<p role="status"><strong>${esc(t("cv_fg_full", { n: num(most) }))}</strong></p>` : ""}<p class="sub">${esc(t("cv_fg_inside_how"))}</p>
      ${h.boss() ? `${h.error("limit", "fgMost")}${field("fgMost", "fg_most", "cv_fg_most", "120", F["most"] ?? (most === null ? "" : String(most)), "numeric")}` : ""}<div class="acts">${h.boss() ? btn("fg:limit", "save", true) : ""}${btn("fg:empty", "cv_fg_empty")}</div>`)}
      ${card("fg_h", "cv_fg_came", `${span()}<p><strong>${esc(t("cv_fg_line", { n: num(all.in), m: num(all.out) }))}</strong></p><ul class="cv-bars">${rows.map((r) => `<li><span>${esc(week ? h.day(r.from) : h.clock(r.from))}</span><span class="cv-two" aria-hidden="true"><i style="inline-size:${Math.round((r.in * 100) / top)}%"></i><i class="out" style="inline-size:${Math.round((r.out * 100) / top)}%"></i></span><span>${esc(t("cv_fg_line", { n: num(r.in), m: num(r.out) }))}</span></li>`).join("")}</ul><p class="sub">${esc(t("cv_fg_never_who"))}</p>`)}`;
  }

  /** Under the picture of one camera. */
  function cameraHtml(c: string): string {
    const w = h.W(), C = w.cams, cam = C.camera(c)!, may = C.can(h.me(), c, "recorded"), T = h.now(), live = !h.at(); let out = "";
    if (may && C.has("search")) {
      const people = heat ? G.heat(c, T - (week ? 7 : 1) * 86_400, T) : null, on = film.length > 0;
      out += card("fg_d", "cv_fg_learn", `${h.error("film", "fg_d")}<div class="acts" ${FG_FIX}>${press("fg:film", t(on ? "cv_fg_film_stop" : "cv_fg_film"), on)}${press("fg:heat", t("cv_fg_heat"), heat)}</div>${on ? `<p role="status">${esc(t("cv_fg_filming", { time: h.clock(film[frame] ?? 0) }))}</p>` : ""}${heat ? `${span()}<p class="sub">${people ? esc(t("cv_fg_heat_n", { n: num(people.people) })) : esc(t("cv_fg_few"))}</p>` : ""}`);
      const S = G.sales(c, T - 7 * 86_400, T); if (S.length) out += card("fg_s", "cv_fg_sales", `<p class="sub">${esc(t("cv_fg_sales_how"))}</p>${S.slice(0, 8).map((s) => `<div class="row"><div><strong>${esc(t(FG_KIND[s.kind] ?? "cv_fg_sale"))}</strong><span class="sub"><bdi>${esc(s.ref)}</bdi> · ${esc(h.day(s.t))} · ${esc(h.clock(s.t))}</span>${s.look ? `<span>${esc(t(s.look === "no_picture" ? "cv_fg_no_picture" : "cv_fg_nobody"))}</span>` : ""}</div>${s.look === "no_picture" ? "" : `<button class="secondary" data-act="fg:sale:${s.t}" aria-label="${esc(`${t("cv_fg_see")}: ${s.ref}`)}">${esc(t("cv_fg_see"))}</button>`}</div>`).join("")}`);
    }
    if (cam.ptz && live) {
      const V = G.views[c] ?? [], r = G.rounds[c], at = r ? G.going(c) : "";
      out += card("fg_v", "cv_fg_views", `<p class="sub">${esc(t("cv_fg_views_how"))}</p>${h.error("view", "fgName")}${field("fgName", "fg_name", "cv_fg_name", t("cv_fg_name_eg"), F["name"] ?? "")}<div class="acts">${btn("fg:keep", "cv_fg_keep", true)}</div>${V.map((v) => `<div class="row"><div><strong><bdi>${esc(v.name)}</bdi></strong></div><div class="acts cv-order"><button class="secondary" data-act="fg:show:${v.id}" aria-label="${esc(`${t("cv_fg_turn")}: ${v.name}`)}">${esc(t("cv_fg_turn"))}</button>${h.boss() ? `<button class="secondary" data-act="fg:drop:${v.id}" aria-label="${esc(`${t("cv_x_remove")}: ${v.name}`)}">${esc(t("cv_x_remove"))}</button>` : ""}</div></div>`).join("")}
        ${V.length < 2 ? `<p class="sub">${esc(t("cv_fg_two"))}</p>` : `${r ? `<p role="status">${esc(at ? t("cv_fg_at", { name: V.find((v) => v.id === at)?.name ?? "" }) : t("cv_fg_waits"))}</p>` : ""}${h.boss() ? `${choose("fgStay", "fg_stay", "cv_fg_stay", F["stay"] ?? String(r?.stay_s ?? 20), FG_STAYS.map((n) => [String(n), t("cv_fg_secs", { n: num(n) })] as const), FG_TIME)}<div class="acts">${press("fg:round", t(r ? "cv_fg_round_off" : "cv_fg_round"), !!r)}</div>` : ""}`}`);
    }
    return out;
  }
  /** The coloured parts on top of the picture; nothing while too few people were there. */
  function over(c: string): string { const p = heat && h.W().cams.can(h.me(), c, "recorded") ? G.heat(c, h.now() - (week ? 7 : 1) * 86_400, h.now()) : null; return p ? `<div class="cv-heat" style="--cols:${FG_COLS}" aria-hidden="true">${p.parts.map((n) => `<i${n ? ` style="opacity:${Math.max(12, Math.round(n * 0.75)) / 100}"` : ""}></i>`).join("")}</div>` : ""; }
  /** Which part of the picture a moving camera shows; null for all of it. */
  function part(c: string): [number, number, number] | null { const p = G.looks[c], f = CCTV_RULES.frame; if (!p || (!p.pan && !p.tilt && !p.near)) return null; const w = Math.round((f * 100) / (125 + 25 * p.near)), most = f - w, put = (n: number): number => Math.max(0, Math.min(most, Math.round(most / 2 + (most * n) / 6))); return [put(p.pan), put(-p.tilt), w]; }

  function act(k: string, x: string, site: string): void {
    const c = h.camera(), me = h.me(), ok = (at: string, r: CmRes): boolean => { if (!r.ok) h.no(at, r); return r.ok; };
    if (k === "today" || k === "week") week = k === "week";
    else if (k === "line") h.line(x);
    else if (k === "limit") { const v = (F["most"] ?? "").trim(); if (v && !/^\d{1,6}$/.test(v)) h.tell("limit", "cv_st_whole", "ga_need_how"); else if (ok("limit", G.setLimit(site, v ? Number(v) : null, me))) { delete F["most"]; h.done(t("cv_st_saved")); } }
    else if (k === "empty") { if (ok("limit", G.isEmpty(site, me))) h.done(t("cv_st_saved")); }
    else if (k === "heat") heat = !heat;
    else if (k === "film") { if (film.length) film = []; else { film = G.minute(c, h.at() || h.now()); frame = 0; last = Date.now(); if (film.length) h.go(film[0]!); else h.tell("film", "cv_nothing", "ga_need_how"); } }
    else if (k === "sale") h.go(Number(x));
    else if (k === "keep") { if (ok("view", G.keepView(c, F["name"] ?? "", me))) delete F["name"]; }
    else if (k === "show") ok("view", G.show(c, x, me));
    else if (k === "drop") ok("view", G.dropView(c, x, me));
    else if (k === "round") { if (ok("view", G.setRound(c, !G.rounds[c], Number(F["stay"] ?? "20"), me))) delete F["stay"]; }
  }
  return {
    siteHtml, cameraHtml, over, part, act, get figures(): LiveCameraFigures { return G; },
    input: (key: string, value: string): boolean => { if (!key.startsWith("fg_")) return false; F[key.slice(3)] = value.slice(0, 60); return true; },
    /** The person moved the camera by hand. */
    moved: (c: string, dir: string): void => { G.moved(c, dir); },
    shut: (): void => { film = []; heat = false; for (const k of Object.keys(F)) delete F[k]; },
    load: (): void => { G = new LiveCameraFigures(h.W().watch); film = []; heat = false; week = false; },
    /** The clock: a full place, a round, and the next second of a day in one minute. */
    tick: (): void => { G.tick(); if (!film.length || Date.now() - last < 1_000) return; last = Date.now(); frame += 1; if (frame < film.length) h.go(film[frame]!); else film = []; },
    live: (c: string): unknown[] => [film.length ? frame : -1, c ? G.going(c) : "", ...h.W().cams.sites.map((s) => G.inside(s.id))],
  };
}
