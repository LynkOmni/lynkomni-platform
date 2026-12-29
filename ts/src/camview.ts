/** The pictures of LynkCCTV (CCTV UPDATE 89): one tile, one large picture and one day line for every LynkCCTV screen. A sample camera is
 *  a drawing, never a photo and never a real person: people and cars are plain shapes. A covered area is drawn over the picture before
 *  anything else, so it is never seen; a camera that is not working says so in words. Words live in web/cctv (cv_), styles in
 *  web/shell/camera.css. Nothing here decides anything: the rules are ts/src/camlive.ts, camalarmlive.ts and camwatchlive.ts. */
import type { CmHealth } from "./camlive.js";
import type { CvPoint } from "./cctv.js";
import type { CaKind, CaSeen } from "./camalarmlive.js";

export const CV_SCENES = ["shop", "yard", "gate", "till", "hall", "parking"] as const;
export type CvScene = (typeof CV_SCENES)[number];
export interface CvBox { kind: CaSeen; at: CvPoint; colour?: string | null }
export interface CvLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; clock: (s: number) => string; num?: (n: number) => string }
export interface CvPicture { id: string; name: string; scene: CvScene; state: CmHealth; since: number; novideo?: boolean; at: number; live: boolean; masks: readonly (readonly CvPoint[])[]; seen: readonly CvBox[]; stamp?: string; blur?: boolean; still?: number; off?: boolean; /** The areas and lines that call somebody, shown while an owner sets them. */ areas?: readonly (readonly CvPoint[])[]; /** How far it is turned, in degrees. */ turned?: number; /** The time in full, with seconds, for a picture of earlier. */ sharp?: string; /** The part of the picture a person zoomed into. */ box?: readonly [number, number, number] | null }

/** A picture is 1600 by 900; places in it are 0 to 10 000 from the top left corner, as the rules count them. */
const cvX = (n: number): number => Math.round(n * 0.16), cvY = (n: number): number => Math.round(n * 0.09);
const cvRect = (x: number, y: number, w: number, h: number, c: string): string => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
const CV_BACK: Record<CvScene, string> = {
  shop: cvRect(0, 520, 1600, 380, "cv-floor") + [120, 560, 1000].map((x) => cvRect(x, 250, 360, 330, "cv-thing") + cvRect(x, 340, 360, 12, "cv-line") + cvRect(x, 440, 360, 12, "cv-line")).join(""),
  yard: cvRect(0, 430, 1600, 470, "cv-floor") + cvRect(90, 210, 520, 330, "cv-thing") + cvRect(170, 300, 150, 240, "cv-line") + Array.from({ length: 12 }, (_, i) => cvRect(700 + i * 78, 280, 12, 220, "cv-line")).join("") + cvRect(690, 330, 910, 12, "cv-line"),
  gate: cvRect(0, 480, 1600, 420, "cv-floor") + cvRect(180, 260, 200, 330, "cv-thing") + cvRect(380, 470, 900, 26, "cv-line") + cvRect(760, 700, 120, 20, "cv-line") + cvRect(760, 800, 120, 20, "cv-line"),
  till: cvRect(0, 600, 1600, 300, "cv-floor") + cvRect(300, 470, 1000, 230, "cv-thing") + cvRect(860, 340, 220, 140, "cv-line") + cvRect(100, 160, 500, 180, "cv-thing"),
  hall: `<path class="cv-floor" d="M0 900L560 420H1040L1600 900z"/>` + cvRect(560, 150, 480, 270, "cv-thing") + cvRect(720, 210, 160, 210, "cv-line") + cvRect(180, 260, 150, 420, "cv-line") + cvRect(1270, 260, 150, 420, "cv-line"),
  parking: cvRect(0, 380, 1600, 520, "cv-floor") + [160, 480, 800, 1120, 1440].map((x) => cvRect(x, 430, 12, 330, "cv-line")).join("") + cvRect(230, 500, 200, 130, "cv-thing") + cvRect(870, 500, 200, 130, "cv-thing"),
};
/** Somebody is there, and nothing more can be told (improvement 32). */
const cvBlurred = (b: CvBox): string => `<g class="cv-seen"><ellipse class="cv-blurred" cx="${cvX(b.at[0])}" cy="${cvY(b.at[1]) - 90}" rx="64" ry="100"/></g>`;
/** A plain shape for what was seen, with a frame around it. */
function cvShape(b: CvBox): string {
  const x = cvX(b.at[0]), y = cvY(b.at[1]), g = (w: number, h: number, inside: string): string => `<g class="cv-seen" transform="translate(${x - w / 2} ${y - h})">${inside}<rect class="cv-frame" x="-14" y="-14" width="${w + 28}" height="${h + 28}" rx="10"/></g>`;
  if (b.kind === "person") return g(90, 210, '<circle class="cv-shape" cx="45" cy="30" r="30"/><rect class="cv-shape" x="12" y="68" width="66" height="142" rx="28"/>');
  if (b.kind === "vehicle") return g(300, 140, '<path class="cv-shape" d="M0 120V70l40-10 40-50h130l50 50 40 10v50z"/><circle class="cv-wheel" cx="70" cy="118" r="24"/><circle class="cv-wheel" cx="230" cy="118" r="24"/>');
  if (b.kind === "bicycle") return g(200, 120, '<circle class="cv-ring" cx="42" cy="78" r="38"/><circle class="cv-ring" cx="158" cy="78" r="38"/><path class="cv-ring" d="M42 78L82 28H138L158 78M82 28L104 78H42"/>');
  if (b.kind === "animal") return g(140, 80, '<path class="cv-shape" d="M10 30h90l14-24 24 18-14 18v38h-16V58H34v22H18V52z"/>');
  return g(90, 80, '<rect class="cv-shape" x="0" y="20" width="90" height="60" rx="8"/><path class="cv-ring" d="M25 20V4h40v16"/>');
}
const CV_WHAT: Record<CaSeen, string> = { person: "cv_person", vehicle: "cv_vehicle", bicycle: "cv_bicycle", animal: "cv_animal", bag: "cv_bag" };
const CV_BAD: Record<Exclude<CmHealth, "ok">, string> = { offline: "cv_offline", covered: "cv_covered", moved: "cv_moved", blurred: "cv_blurred", not_recording: "cv_not_recording" };
export const cvWhat = (L: CvLook, k: CaSeen): string => L.t(CV_WHAT[k]);
export const cvBad = (L: CvLook, s: CmHealth, since: number): string => (s === "ok" ? "" : L.t(CV_BAD[s], { time: L.clock(since) }));
/** The picture itself with its text for people who cannot see it. A camera with no picture shows none: an old one is never shown as now. */
export function camPictureHtml(L: CvLook, p: CvPicture): string {
  const dark = !!p.novideo || !!p.off || p.state === "offline" || p.state === "covered", bad = p.off ? L.t("cv_n_off") : p.novideo ? L.t("cv_no_video") : cvBad(L, p.state, p.since), say = dark ? bad : p.seen.length ? p.seen.map((s) => cvWhat(L, s.kind)).join(", ") : L.t("cv_nobody");
  return `<span class="cv-pic${dark ? " cv-none" : ""}"><svg viewBox="${p.box ? `${cvX(p.box[0])} ${cvY(p.box[1])} ${cvX(p.box[2])} ${cvY(p.box[2])}` : "0 0 1600 900"}" role="img" aria-label="${L.esc(`${p.name}: ${say}`)}">${dark ? "" : `${p.turned ? `<g transform="rotate(${p.turned} 800 450)${p.turned % 180 ? " translate(800 450) scale(0.5625) translate(-800 -450)" : ""}">` : ""}${CV_BACK[p.scene]}${p.seen.map((s) => (p.blur && s.kind === "person" ? cvBlurred(s) : cvShape(s))).join("")}${p.masks.map((m) => `<polygon class="cv-mask" points="${m.map((q) => `${cvX(q[0])},${cvY(q[1])}`).join(" ")}"/>`).join("")}${(p.areas ?? []).map((m) => `<polygon class="cv-area" points="${m.map((q) => `${cvX(q[0])},${cvY(q[1])}`).join(" ")}"/>`).join("")}${p.turned ? "</g>" : ""}`}</svg>`
    + `${bad ? `<span class="cv-over">${L.icon("ui-warning")}<span>${L.esc(bad)}</span></span>` : ""}<span class="cv-foot"><bdi>${L.esc(p.name)}</bdi><span>${p.live && !dark && !p.still ? `<span class="cv-dot" aria-hidden="true"></span>${L.esc(L.t("cv_live"))}` : L.esc(p.sharp ?? L.clock(p.at))}</span></span>${p.still && !dark ? `<span class="cv-stamp">${L.esc(L.t("cv_n_still", { n: L.num?.(p.still) ?? String(p.still) }))}</span>` : ""}${p.stamp ? `<span class="cv-stamp">${L.esc(p.stamp)}</span>` : ""}</span>`;
}
/** Many cameras: each a button that opens it. */
export const camGridHtml = (L: CvLook, all: readonly CvPicture[], act: ((id: string) => string) | null, row = 0): string => `<div class="cv-grid"${row ? ` data-row="${row}"` : ""}>${all.map((p) => act ? `<button type="button" class="cv-tile" data-act="${L.esc(act(p.id))}">${camPictureHtml(L, p)}</button>` : `<div class="cv-tile">${camPictureHtml(L, p)}</div>`).join("")}</div>`;
/** The day of one camera: what was recorded, what is missing (said in words too), the alarms, and where the picture is now. */
export function camDayHtml(L: CvLook, d: { from: number; until: number; now: number; at: number; gaps: readonly (readonly [number, number])[]; alarms: readonly number[]; id: string }): string {
  const all = d.until - d.from, end = Math.min(d.now, d.until), w = (a: number, b: number): string => `inset-inline-start:${Math.min(99, ((a - d.from) / all) * 100)}%;inline-size:${Math.max(0.4, ((Math.min(b, d.now) - a) / all) * 100)}%`, gaps = d.gaps.filter(([a, b]) => b > d.from && a < d.now);
  return `<div class="cv-day"><div class="cv-bar" aria-hidden="true"><span class="cv-rec" style="${w(d.from, end)}"></span>${gaps.map(([a, b]) => `<span class="cv-gap" style="${w(Math.max(a, d.from), Math.min(b, end))}"></span>`).join("")}${d.alarms.filter((a) => a >= d.from && a < d.until).map((a) => `<span class="cv-tick" style="inset-inline-start:min(calc(100% - 6px), ${((a - d.from) / all) * 100}%)"></span>`).join("")}</div>
    <label class="field" for="${d.id}"><span>${L.esc(L.t("cv_time"))}: <strong>${L.esc(L.clock(d.at))}</strong></span><input type="range" id="${d.id}" data-field="at" min="${d.from}" max="${end}" step="60" value="${d.at}" aria-valuetext="${L.esc(L.clock(d.at))}"></label>
    ${gaps.length ? `<p class="sub">${gaps.map(([a, b]) => L.esc(L.t("cv_gap", { from: L.clock(a), to: L.clock(Math.min(b, end)) }))).join("<br>")}</p>` : ""}</div>`;
}
const CV_WHY: Record<CaKind, string> = { intrusion: "cv_a_intrusion", line: "cv_a_line", loiter: "cv_a_loiter", left: "cv_a_left", crowd: "cv_a_crowd", motion: "cv_a_motion", covered: "cv_a_covered", moved: "cv_a_moved", offline: "cv_a_offline", panic: "cv_a_panic", duress: "cv_a_duress", smoke: "cv_a_smoke", fall: "cv_a_fall", sensor: "cv_a_sensor", own: "cv_a_own", not_opened: "cv_a_not_opened", not_closed: "cv_a_not_closed" };
/** What an alarm says, in one plain sentence. It says what was seen, never who and never that somebody did wrong. */
export const cvAlarm = (L: CvLook, k: CaKind): string => L.t(CV_WHY[k]);
