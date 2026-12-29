/** Letting somebody outside see one camera live or one alarm (master blueprint 89): who, why and for how long; every link that runs, how
 *  often it was opened and one button to stop it; and the page the other person sees. Rules: ts/src/camlinks.ts. Acts ln:…; typing
 *  data-field ln_…; words cv_ln_ (web/cctv). */
import type { CmRes } from "./camlive.js";
import type { CaAlarm, LiveCameraAlarms } from "./camalarmlive.js";
import { CCTV_RULES } from "./cctv.generated.js";
import { LiveCameraLinks, type CkLink } from "./camlinks.js";
import { noticeHtml } from "./errorbox.js";

export interface LnHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number) => string; locale: () => string; when: (s: number) => string; now: () => number; me: () => string; boss: () => boolean; cam: (id: string) => string; alarm: (a: CaAlarm) => string; camera: () => string; code: () => string;
  /** The picture as the other person sees it: people blurred or not, nothing of who watches here. */ picture: (camera: string, at: number, clear: boolean, stamp: string) => string;
  btn: (a: string, word: string, main?: boolean, off?: boolean) => string; field: (id: string, key: string, word: string, hint: string, value: string, mode?: string) => string; choose: (id: string, key: string, word: string, value: string, opts: readonly (readonly [string, string])[], order?: string) => string; error: (at: string, id: string) => string; no: (at: string, r: CmRes) => void;
  A: () => LiveCameraAlarms;
}
/** So many minutes as a person says it: 30 minutes, 3 hours, 7 days. */
export function lnLong(minutes: number, locale: string): string { const [n, unit] = minutes < 60 ? [minutes, "minute"] : minutes < 2_880 ? [minutes / 60, "hour"] : [minutes / 1_440, "day"]; return new Intl.NumberFormat(locale, { style: "unit", unit: unit as string, unitDisplay: "long" }).format(n as number); }
export function camLinkView(h: LnHost) {
  const { t, esc, num, btn, field, choose } = h; let K = new LiveCameraLinks(h.A()), ask = "", clear = false, seen = "", link = ""; const F: Record<string, string> = {};
  const times = (alarm: boolean): readonly number[] => (alarm ? CCTV_RULES.links.hours.map((x) => x * 60) : CCTV_RULES.links.live_minutes);
  function formHtml(alarm: boolean): string {
    return `${h.error("link", "lnWho")}<p class="sub">${esc(t(alarm ? "cv_ln_alarm_how" : "cv_ln_how"))}</p>${field("lnWho", "ln_who", "cv_viewer", "Kofi Mensah", F["who"] ?? "")}${field("lnWhy", "ln_why", "cv_plate_why", t("cv_j_title_hint"), F["why"] ?? "")}${choose("lnLong", "ln_long", "cv_st_long", F["long"] ?? String(times(alarm)[alarm ? 2 : 1]), times(alarm).map((m) => [String(m), lnLong(m, h.locale())] as const), 'data-order="fixed" data-why="time_size"')}
      <div class="acts"><button class="secondary" aria-pressed="${clear}" data-act="ln:clear">${esc(t("cv_y_show"))}</button></div><div class="acts">${btn("ln:make", "cv_ln_make", true)}${btn("ln:shut", "cancel")}</div>`;
  }
  const rowHtml = (l: CkLink): string => `<div class="cv-line"><p><strong><bdi>${esc(l.viewer)}</bdi></strong> <span class="sub">${esc(t("cv_link_until", { time: h.when(l.until) }))} · ${esc(l.opened.length ? t("cv_ln_opened", { n: num(l.opened.length) }) : t("cv_ln_never"))}</span></p><div class="acts"><button class="secondary" aria-pressed="${seen === l.id}" data-act="ln:see:${l.id}">${esc(t("cv_ln_see"))}</button><button class="secondary" data-act="ln:stop:${l.id}" aria-label="${esc(`${t("cv_unshare")}: ${l.viewer}`)}">${esc(t("cv_unshare"))}</button></div>${seen === l.id ? pageHtml(l) : ""}</div>`;
  /** The page behind the link, as the other person sees it. */
  function pageHtml(l: CkLink): string {
    const a = l.alarm ? h.A().alarms.find((q) => q.id === l.alarm) : null;
    return `<figure class="cv-mid cv-ln-page">${h.picture(l.camera, a ? a.t : 0, l.clear, `${l.viewer} · ${h.when(h.now())}`)}</figure><p>${a ? `<strong>${esc(h.alarm(a))}</strong> · ${esc(h.when(a.t))} · ` : ""}${esc(h.cam(l.camera))}</p><p class="sub">${esc(t("cv_link_until", { time: h.when(l.until) }))}</p>`;
  }
  /** Under the picture of one camera: only for who may take video out. */
  function cameraHtml(c: string): string {
    if (!h.boss() || !h.A().c.can(h.me(), c, "export")) return ""; const l = K.running(c), al = h.A().alarms.filter((a) => a.camera === c && a.kind !== "duress").at(-1);
    return `<section class="card" aria-labelledby="ln_t"><h3 id="ln_t">${esc(t("cv_ln_t"))}</h3>${link ? noticeHtml(t, { level: "success", text: t("cv_link", { link }) }) : ""}${ask ? formHtml(ask !== "live") : `<div class="acts" data-order="fixed" data-why="most_used">${btn("ln:live", "cv_ln_go")}${al ? btn(`ln:alarm:${al.id}`, "cv_ln_alarm") : ""}</div>`}${l.map(rowHtml).join("")}</section>`;
  }
  function act(k: string, x: string): void {
    const c = h.camera(); if (k !== "see") link = "";
    if (k === "live" || k === "alarm") { ask = k === "live" ? "live" : x; clear = false; delete F["long"]; } else if (k === "shut") ask = ""; else if (k === "clear") clear = !clear;
    else if (k === "make") { const code = h.code(), alarm = ask === "live" ? "" : ask, r = K.make({ camera: c, ...(alarm ? { alarm } : {}), viewer: F["who"] ?? "", why: F["why"] ?? "", minutes: Number(F["long"] ?? times(!!alarm)[alarm ? 2 : 1]), clear }, code, h.me()); if (r.ok) { ask = ""; link = `share.lynkomni.com/cctv#${code}`; seen = r.id ?? ""; for (const q of Object.keys(F)) delete F[q]; } else h.no("link", r); }
    else if (k === "see") seen = seen === x ? "" : x; else if (k === "stop") { const r = K.stop(x, h.me()); if (!r.ok) h.no("link", r); }
  }
  const shut = (): void => { ask = ""; seen = ""; link = ""; for (const k of Object.keys(F)) delete F[k]; };
  return { cameraHtml, act, input: (f: string, v: string): void => { F[f.slice(3)] = v.slice(0, 200); }, shut, load: (): void => { K = new LiveCameraLinks(h.A()); shut(); }, get links(): LiveCameraLinks { return K; }, live: (): unknown => K.running().map((l) => [l.id, l.opened.length]) };
}
