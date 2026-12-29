/** LynkCCTV's working engine (CCTV UPDATE, master blueprint section 89; catalog/cctv.v1.json): cameras and sites, who may look,
 *  recording and what is missing in it, how long it is kept, evidence and requests from people. It works alone and with no
 *  connection. It never holds a picture: a piece of video is named by its own fingerprint and stays on the site. */
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";
import { CCTV_RULES } from "./cctv.generated.js";
import { cvBytesADay, cvDaysOnDisk, cvGaps, cvInside, cvKeepDays, cvScore, cvSeal, cvShapeProblem } from "./cctv.js";
import type { CvPoint, CvProblem } from "./cctv.js";
import { gtInHours } from "./gate.js";
import type { GtHours } from "./gate.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

export type CmTier = (typeof CCTV_RULES.tiers)[number];
export type CmLog = (typeof CCTV_RULES.log)[number];
export type CmMode = (typeof CCTV_RULES.modes)[number];
export type CmHealth = (typeof CCTV_RULES.health.states)[number];
export interface CmRes { ok: boolean; why?: string; id?: string }
/** What a country's confirmed law allows; null means nobody confirmed it yet, and the safe answer applies. */
export interface CmLaw { keep_days: number | null; request_days: number | null; sound: boolean | null; faces: boolean | null }
export interface CmSite { id: string; name: string; keep_days: number; two: boolean; closed: GtHours[]; mode: CmMode | null; staff_why: string; signs: boolean; /** Where it is on the map, as somebody of the business put it. */ spot?: LocPlace }
/** What a camera can do besides seeing: speak, sound a siren, switch on lights. */
export type CmTool = (typeof CCTV_RULES.tools.kinds)[number];
export interface CmCamera { id: string; site: string; name: string; place: "public" | "staff" | "private"; kbps: number; share_bp: number; ptz: boolean; sound: boolean; recorder: string | null; home: string | null; at: { state: CmHealth; t: number }; weak_password: boolean; old_software: boolean; masks: CvPoint[][]; /** How far the picture is turned, in degrees; what was drawn on it turns with it. */ turned?: 0 | 90 | 180 | 270; /** What the people here want to know about it. */ note?: string; /** Its own light blinks until then, so somebody can find it. */ blinks?: number; /** Taken down then; its video stays until its days are over. */ gone?: number; off: boolean; tools: CmTool[]; blur: boolean; signer: CmSigner | null; trusts: string | null; /** Where it hangs, which way it looks (degrees from north) and how far it sees. */ spot?: { at: LocPlace; dir: number; reach_m: number } }
/** Who signs a camera's own video: what the camera says about itself, the fingerprint of its certificate, and whether a maker the site trusts stands behind it. */
export interface CmSigner { maker: string; serial: string; certificate: string; known: boolean }
export type CmSigned = "right" | "changed" | "missing" | null;
export interface CmRecorder { id: string; site: string; disk: number; used: number; room: number; spare: boolean; beat: number; back: number | null }
export interface CmPiece { id: string; camera: string; start: number; end: number; bytes: number; digest: string; seal: string; from: "recorder" | "camera"; recorder: string | null; gone: "time" | "full" | "asked" | null; signed: CmSigned }
export interface CmGrant { id: string; who: string; cameras: string[] | null; live: boolean; recorded: boolean; export: boolean; hours: GtHours[] | null; until: number | null; by: string; ended: boolean }
export interface CmLock { id: string; cameras: string[]; start: number; end: number; until: number; reason: string; by: string; ended: number | null }
export interface CmPack { id: string; cameras: string[]; start: number; end: number; reason: string; blur: boolean; clear_why: string; /** The one person who stays clear in a copy for that person, as staff picked them on the picture. */ only: string; by: string; second: string | null; t: number; pieces: { id: string; digest: string }[]; missing: { camera: string; from: number; to: number }[]; print: string; signed: { right: number; wrong: number; none: number }; hands: { who: string; to: string; t: number }[] }
export interface CmShare { id: string; pack: string; code: string; viewer: string; until: number; stopped: boolean; opened: number[] }
export interface CmRequest { id: string; site: string; kind: (typeof CCTV_RULES.requests.kinds)[number]; cameras: string[]; start: number; end: number; asked: number; due: number; state: (typeof CCTV_RULES.requests.states)[number]; answer: string; by: string | null; left: number }

export const cmNo = (why: string): CmRes => ({ ok: false, why });
export const cmOk = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
/** The farthest a camera is from its site and the farthest one sees, in metres (working values). */
const CM_NEAR_M = 5_000, CM_REACH_M = 500, CM_DAY = 86_400, CM_SAFE: CmLaw = { keep_days: null, request_days: null, sound: null, faces: null };

export class LiveCameras {
  sites: CmSite[] = [];
  cameras: CmCamera[] = [];
  recorders: CmRecorder[] = [];
  pieces: CmPiece[] = [];
  grants: CmGrant[] = [];
  locks: CmLock[] = [];
  packs: CmPack[] = [];
  /** Copies leave with content credentials (services/camera_proof.py): only once the business has its own certificate on the recorder. */
  credentials = false;
  shares: CmShare[] = [];
  requests: CmRequest[] = [];
  /** Who did what and when. Never a face, a plate or a name. */
  log: { t: number; what: CmLog; by: string | null; ref: string }[] = [];
  private tail = new Map<string, string>();
  private first = new Map<string, string>();
  private warned = new Set<string>();
  private n = 0;
  constructor(public people: readonly { id: string; role: string }[], private key: string, public now: () => number, public plan: CmTier = "Max", public offset = 0, public law: CmLaw = CM_SAFE) {}

  role(who: string): string { return this.people.find((p) => p.id === who)?.role ?? ""; }
  may(who: string, what: keyof typeof CCTV_RULES.roles): boolean { return (CCTV_RULES.roles[what] as readonly string[]).includes(this.role(who)); }
  id(p: string): string { return `${p}${++this.n}`; }
  note(what: CmLog, by: string | null, ref: string): void { this.log.push({ t: this.now(), what, by, ref }); }
  has(part: keyof typeof CCTV_RULES.needs): boolean { return CCTV_RULES.tiers.indexOf(this.plan) >= CCTV_RULES.tiers.indexOf(CCTV_RULES.needs[part] as CmTier); }
  limit(what: keyof typeof CCTV_RULES.limits): number | null { return CCTV_RULES.limits[what][CCTV_RULES.tiers.indexOf(this.plan)] ?? null; }
  site(id: string): CmSite | undefined { return this.sites.find((s) => s.id === id); }
  /** Cameras that were taken down: in no list any more, but what they recorded still says where it came from. */
  past: CmCamera[] = [];
  camera(id: string): CmCamera | undefined { return this.cameras.find((c) => c.id === id) ?? this.past.find((c) => c.id === id); }

  // ---- sites and cameras
  addSite(x: { name: string; keep_days?: number; two?: boolean; closed?: GtHours[] }, by: string): CmRes {
    if (!this.may(by, "manage")) return cmNo("not_allowed"); if (!x.name.trim()) return cmNo("name_missing"); const cap = this.limit("sites"); if (cap !== null && this.sites.length >= cap) return cmNo("higher_plan");
    const keep = x.keep_days ?? CCTV_RULES.keep.days_default; if (!cmOk(keep) || !keep) return cmNo("not_whole"); const id = this.id("cs"); this.sites.push({ id, name: x.name.trim(), keep_days: keep, two: x.two ?? false, closed: x.closed ?? [], mode: null, staff_why: "", signs: false }); this.note("site_added", by, id); return { ok: true, id };
  }
  /** extra: cameras paid for beyond the plan. A toilet or a changing room is refused, whoever asks. */
  addCamera(x: { site: string; name: string; place: CmCamera["place"] | "toilet" | "changing_room"; kbps: number; share_bp?: number; ptz?: boolean; sound?: boolean; recorder?: string; tools?: CmTool[] }, by: string, extra = 0): CmRes {
    if (!this.may(by, "set_up")) return cmNo("not_allowed"); if (x.place === "toilet" || x.place === "changing_room") return cmNo("never_here"); if (!this.site(x.site)) return cmNo("no_site"); if (!x.name.trim()) return cmNo("name_missing");
    if (!cmOk(x.kbps) || !cmOk(x.share_bp ?? 10_000) || (x.share_bp ?? 0) > 10_000) return cmNo("not_whole"); if (this.cameras.length >= this.limit("cameras")! + extra) return cmNo("higher_plan"); if (x.sound) return cmNo("sound_not_allowed");   // nothing in LynkOmni records a voice (owner, 29 December 2026), whatever a country allows
   
    const r = x.recorder ? this.recorders.find((q) => q.id === x.recorder) : undefined; if (x.recorder && (!r || r.site !== x.site)) return cmNo("no_recorder"); if (r && this.on(r.id) >= r.room) return cmNo("recorder_full");
    const id = this.id("cc"); this.cameras.push({ id, site: x.site, name: x.name.trim(), place: x.place, kbps: x.kbps, share_bp: x.share_bp ?? 10_000, ptz: x.ptz ?? false, sound: x.sound ?? false, recorder: x.recorder ?? null, home: x.recorder ?? null, at: { state: "ok", t: this.now() }, weak_password: false, old_software: false, masks: [], off: false, tools: [...(x.tools ?? [])], blur: false, signer: null, trusts: null }); this.note("camera_added", by, id); return { ok: true, id };
  }
  /** Puts a site on the map, or a camera of it: only by who may set cameras up, and a camera only near its own site. */
  placeSite(site: string, at: LocPlace | null, by: string): CmRes { const s = this.site(site); if (!this.may(by, "set_up")) return cmNo("not_allowed"); if (!s) return cmNo("no_site"); if (!at) return cmNo("place"); s.spot = [...at]; this.note("placed", by, site); return { ok: true, id: site }; }
  placeCamera(camera: string, x: { at: LocPlace | null; dir: number; reach_m: number }, by: string): CmRes {
    const c = this.camera(camera); if (!this.may(by, "set_up")) return cmNo("not_allowed"); if (!c) return cmNo("no_camera"); if (!x.at) return cmNo("place"); if (!cmOk(x.dir) || x.dir >= 360 || !cmOk(x.reach_m) || !x.reach_m || x.reach_m > CM_REACH_M) return cmNo("not_whole");
    const s = this.site(c.site)!; if (s.spot && locDistanceM(s.spot, x.at) > CM_NEAR_M) return cmNo("far"); s.spot ??= [...x.at]; c.spot = { at: [...x.at], dir: x.dir, reach_m: x.reach_m }; this.note("placed", by, camera); return { ok: true, id: camera };
  }
  /** One change to many cameras: all of them or none, so nothing is left half done. */
  change(ids: readonly string[], x: Partial<Pick<CmCamera, "kbps" | "share_bp" | "off">>, by: string): CmRes {
    if (!this.may(by, "set_up")) return cmNo("not_allowed"); const L = ids.map((i) => this.camera(i)); if (!L.length || L.some((c) => !c)) return cmNo("no_camera"); if ((x.kbps !== undefined && !cmOk(x.kbps)) || (x.share_bp !== undefined && (!cmOk(x.share_bp) || x.share_bp > 10_000))) return cmNo("not_whole");
    for (const c of L) { Object.assign(c!, x); this.note("camera_changed", by, c!.id); } return { ok: true };
  }
  /** Everything about one camera that may change later. A toilet or a changing room is refused here too. */
  setUp(camera: string, x: { name?: string; place?: CmCamera["place"] | "toilet" | "changing_room"; kbps?: number; share_bp?: number; turned?: number; note?: string }, by: string): CmRes {
    const c = this.cameras.find((q) => q.id === camera); if (!c) return cmNo("no_camera"); if (!this.may(by, "set_up")) return cmNo("not_allowed"); if (x.name !== undefined && !x.name.trim()) return cmNo("name_missing"); if (x.place === "toilet" || x.place === "changing_room") return cmNo("never_here");
    if ([x.kbps, x.share_bp].some((n) => n !== undefined && (!cmOk(n) || !n)) || (x.share_bp ?? 0) > 10_000 || (x.turned !== undefined && ![0, 90, 180, 270].includes(x.turned))) return cmNo("not_whole");
    if (x.name !== undefined) c.name = x.name.trim().slice(0, 60); if (x.place) c.place = x.place; if (x.kbps) c.kbps = x.kbps; if (x.share_bp) c.share_bp = x.share_bp; if (x.turned !== undefined) c.turned = x.turned as 0 | 90 | 180 | 270; if (x.note !== undefined) c.note = x.note.trim().slice(0, 200); this.note("camera_changed", by, camera); return { ok: true, id: camera };
  }
  /** What the device itself is told: start again, or let its light blink. Handed in by whoever speaks to the cameras. */
  tells: ((camera: string, what: "restart" | "blink") => void) | null = null;
  /** It gives no picture until it answers again; the day line shows those minutes as missing. */
  restart(camera: string, by: string): CmRes { const c = this.cameras.find((q) => q.id === camera); if (!c) return cmNo("no_camera"); if (!this.may(by, "set_up")) return cmNo("not_allowed"); c.at = { state: "not_recording", t: this.now() }; this.note("camera_changed", by, camera); this.tells?.(camera, "restart"); return { ok: true, id: camera }; }
  blink(camera: string, by: string): CmRes { const c = this.cameras.find((q) => q.id === camera); if (!c) return cmNo("no_camera"); if (!this.may(by, "operate")) return cmNo("not_allowed"); c.blinks = this.now() + 60; this.tells?.(camera, "blink"); return { ok: true, id: camera }; }
  /** Taken down. Its video stays, and is deleted when its days are over like all other video. */
  takeDown(camera: string, by: string): CmRes { const i = this.cameras.findIndex((q) => q.id === camera); if (i < 0) return cmNo("no_camera"); if (!this.may(by, "decide")) return cmNo("not_allowed"); const c = this.cameras.splice(i, 1)[0]!; this.past.push(Object.assign(c, { off: true, gone: this.now() })); this.note("camera_changed", by, camera); return { ok: true, id: camera }; }
  /** Another camera hangs where this one was: the same name, places and areas, and the old video on the same line. */
  swap(camera: string, by: string): CmRes { const c = this.cameras.find((q) => q.id === camera); if (!c) return cmNo("no_camera"); if (!this.may(by, "set_up")) return cmNo("not_allowed"); Object.assign(c, { at: { state: "ok", t: this.now() }, signer: null, trusts: null, weak_password: false, old_software: false }); this.note("camera_changed", by, camera); return { ok: true, id: camera }; }
  /** Brought in from another system: it records only once its picture came (ts/src/cammove.ts). */
  waits(camera: string): void { const c = this.camera(camera); if (c) c.at = { state: "not_recording", t: this.now() }; }
  arrived(camera: string, by: string): CmRes { const c = this.camera(camera); if (!c || c.at.state !== "not_recording") return cmNo("no_camera"); if (!this.may(by, "set_up")) return cmNo("not_allowed"); c.at = { state: "ok", t: this.now() }; this.note("camera_changed", by, camera); return { ok: true }; }
  /** The recorder gave this camera a new password (ts/src/camconnect.ts). */
  /** A camera that came back with new software and a whole picture (services/camera_care.py update_software). */
  renewed(camera: string, by: string): CmRes { const c = this.camera(camera); if (!c) return cmNo("no_camera"); if (!this.may(by, "set_up")) return cmNo("not_allowed"); c.old_software = false; this.note("camera_changed", by, camera); return { ok: true }; }
  strong(camera: string, by: string): CmRes { const c = this.camera(camera); if (!c) return cmNo("no_camera"); if (!this.may(by, "set_up")) return cmNo("not_allowed"); c.weak_password = false; this.note("camera_changed", by, camera); return { ok: true }; }
  /** Areas nobody ever sees, live or recorded: a neighbour's window, a screen with PINs. Taking one away needs a manager and a reason. */
  mask(camera: string, shape: CvPoint[], by: string): CmRes { const c = this.camera(camera); if (!c) return cmNo("no_camera"); if (!this.may(by, "set_up")) return cmNo("not_allowed"); const w = cvShapeProblem(shape); if (w) return cmNo(w); c.masks.push(shape.map((p) => [p[0], p[1]] as const)); this.note("mask_set", by, camera); return { ok: true }; }
  unmask(camera: string, at: number, reason: string, by: string): CmRes { const c = this.camera(camera); if (!c?.masks[at]) return cmNo("no_mask"); if (!this.may(by, "decide")) return cmNo("not_allowed"); if (!reason.trim()) return cmNo("reason_missing"); c.masks.splice(at, 1); this.note("mask_removed", by, camera); return { ok: true }; }
  hidden(camera: string, p: CvPoint): boolean { return !!this.camera(camera)?.masks.some((m) => cvInside(m, p)); }

  // ---- people blurred first
  private clear: { who: string; camera: string; until: number }[] = [];
  /** Who lifted a blur, when, and why: for the owner to read. */
  lifted: { who: string; camera: string; t: number; why: string }[] = [];
  /** On by who sets cameras up; off again only by a manager or the owner, with a reason. */
  setBlur(camera: string, on: boolean, reason: string, by: string): CmRes { const c = this.camera(camera); if (!c) return cmNo("no_camera"); if (!this.may(by, on ? "set_up" : "decide")) return cmNo("not_allowed"); if (!on && !reason.trim()) return cmNo("reason_missing"); c.blur = on; this.note("blur_set", by, `${camera}:${on ? "on" : "off"}`); return { ok: true }; }
  /** One person sees people clearly here for a few minutes, with a reason. For nobody else does anything change. */
  clearly(camera: string, reason: string, by: string): CmRes { const c = this.camera(camera); if (!c) return cmNo("no_camera"); if (!this.may(by, "decide")) { this.note("refused", by, `${camera}:blur`); return cmNo("not_allowed"); } if (!reason.trim()) return cmNo("reason_missing"); this.clear = [...this.clear.filter((x) => !(x.who === by && x.camera === camera)), { who: by, camera, until: this.now() + CCTV_RULES.blur.clear_s }]; this.lifted.push({ who: by, camera, t: this.now(), why: reason.trim() }); this.note("blur_lifted", by, camera); return { ok: true, id: camera }; }
  /** Until when this person sees people clearly; 0: blurred; null: nothing is blurred here. */
  clearUntil(who: string, camera: string): number | null { if (!this.camera(camera)?.blur) return null; const x = this.clear.find((q) => q.who === who && q.camera === camera); return x && x.until > this.now() ? x.until : 0; }

  // ---- open, closed, away
  mode(site: string): CmMode { const s = this.site(site)!; return s.mode ?? (s.closed.some((h) => gtInHours(h, this.now(), this.offset)) ? "closed" : "open"); }
  /** By hand, or null to follow the hours again. */
  setMode(site: string, mode: CmMode | null, by: string): CmRes { const s = this.site(site); if (!s) return cmNo("no_site"); if (!this.may(by, "operate")) return cmNo("not_allowed"); s.mode = mode; this.note("mode_set", by, site); return { ok: true }; }
  /** Staff places are recorded only while the site is closed, unless the owner wrote why. */
  staffPlaces(site: string, why: string, by: string): CmRes { const s = this.site(site); if (!s) return cmNo("no_site"); if (this.role(by) !== "owner") return cmNo("not_allowed"); s.staff_why = why.trim(); this.note("camera_changed", by, site); return { ok: true }; }
  records(camera: string): boolean { const c = this.camera(camera)!, s = this.site(c.site)!; return !c.off && (c.place !== "staff" || !!s.staff_why || this.mode(c.site) !== "open"); }

  // ---- who may look
  give(x: { who: string; cameras?: string[]; live?: boolean; recorded?: boolean; export?: boolean; hours?: GtHours[]; until?: number }, by: string): CmRes {
    if (!this.may(by, "manage")) return cmNo("not_allowed"); if (x.who === by) return cmNo("not_yourself"); if (x.cameras?.some((c) => !this.camera(c))) return cmNo("no_camera"); if (x.until !== undefined && (!cmOk(x.until) || x.until <= this.now())) return cmNo("times");
    const id = this.id("cg"); this.grants.push({ id, who: x.who, cameras: x.cameras ?? null, live: x.live ?? false, recorded: x.recorded ?? false, export: x.export ?? false, hours: x.hours ?? null, until: x.until ?? null, by, ended: false }); this.note("access_given", by, id); return { ok: true, id };
  }
  end(grant: string, by: string): CmRes { const g = this.grants.find((q) => q.id === grant); if (!g || g.ended) return cmNo("no_grant"); if (!this.may(by, "manage")) return cmNo("not_allowed"); g.ended = true; this.note("access_ended", by, grant); return { ok: true, id: grant }; }
  /** The owner sees all but a private place of somebody else; everybody else only what they were given, in their hours. */
  can(who: string, camera: string, what: "live" | "recorded" | "export"): boolean {
    const c = this.camera(camera), t = this.now(); if (!c) return false; if (this.role(who) === "owner" && c.place !== "private") return true;
    return this.grants.some((g) => g.who === who && !g.ended && g[what] && (g.cameras === null ? c.place !== "private" : g.cameras.includes(camera)) && (g.until === null || t < g.until) && (!g.hours || g.hours.some((h) => gtInHours(h, t, this.offset))));
  }
  /** Every look is written down, the refused ones too. A site with the two-person rule asks a second person for what was recorded. */
  look(who: string, camera: string, what: "live" | "recorded", second: string | null = null): CmRes {
    const c = this.camera(camera); if (!c) return cmNo("no_camera"); const no = !this.can(who, camera, what) ? "not_allowed" : what === "recorded" && this.site(c.site)!.two && (!second || second === who || !this.can(second, camera, what)) ? "needs_second" : null;
    this.note(no ? "refused" : "looked", who, `${camera}:${what}`); return no ? cmNo(no) : { ok: true, id: camera };
  }
  /** Still pictures somebody saved: which camera, which moment and who, with a fingerprint. Only who may take video out may save one, and a
   *  picture of people who are blurred for this person stays blurred. */
  stills: { id: string; camera: string; at: number; t: number; by: string; blur: boolean; print: string }[] = [];
  still(camera: string, at: number, by: string): CmRes {
    const c = this.camera(camera), t = at || this.now(); if (!c) return cmNo("no_camera"); if (!this.can(by, camera, "export") || !this.can(by, camera, at ? "recorded" : "live")) { this.note("refused", by, `${camera}:still`); return cmNo("not_allowed"); }
    if (at ? this.missing(camera, t - 5, t + 5).length > 0 : ["offline", "covered"].includes(c.at.state) || c.off) return cmNo("nothing_recorded");
    const id = this.id("cp"), blur = this.clearUntil(by, camera) === 0; this.stills.push({ id, camera, at: t, t: this.now(), by, blur, print: shaHex(sha256(shaUtf8(`${this.key}|${id}|${camera}|${t}|${blur}`))) }); this.note("exported", by, `${camera}:still`); return { ok: true, id };
  }
  /** For the owner, a manager or an auditor: every look at a camera, export, deletion and change. */
  audit(by: string, from: number, until: number): LiveCameras["log"] | null { return this.may(by, "check") ? this.log.filter((l) => l.t >= from && l.t < until) : null; }

  // ---- recording
  addRecorder(x: { site: string; disk: number; room: number; spare?: boolean }, by: string): CmRes { if (!this.may(by, "set_up")) return cmNo("not_allowed"); if (!this.site(x.site)) return cmNo("no_site"); if (!cmOk(x.disk) || !cmOk(x.room) || !x.room) return cmNo("not_whole"); const id = this.id("cr"); this.recorders.push({ id, site: x.site, disk: x.disk, used: 0, room: x.room, spare: x.spare ?? false, beat: this.now(), back: null }); return { ok: true, id }; }
  private on(recorder: string): number { return this.cameras.filter((c) => c.recorder === recorder).length; }
  /** A piece of video that was written. The same piece again changes nothing; one from the camera's own card fills a gap later. */
  piece(x: { camera: string; start: number; end: number; bytes: number; digest: string; from?: CmPiece["from"]; signed?: CmSigned; signer?: CmSigner | null }): CmRes {
    const c = this.camera(x.camera); if (!c) return cmNo("no_camera"); if (![x.start, x.end, x.bytes].every(cmOk) || x.end <= x.start || x.end > this.now()) return cmNo("times"); if (!/^[0-9a-f]{64}$/.test(x.digest)) return cmNo("fingerprint");
    const was = this.pieces.find((p) => p.camera === x.camera && p.digest === x.digest && p.start === x.start); if (was) return { ok: true, id: was.id };
    const id = this.id("cp"), before = this.tail.get(x.camera) ?? "", seal = cvSeal(this.key, before, x.camera, x.start, x.end, x.digest); this.tail.set(x.camera, seal);
    this.pieces.push({ id, camera: x.camera, start: x.start, end: x.end, bytes: x.bytes, digest: x.digest, seal, from: x.from ?? "recorder", recorder: c.recorder, gone: null, signed: x.signed ?? null }); if (x.signed === "changed") this.note("signature_wrong", null, x.camera); if (x.signer && /^[0-9a-f]{64}$/.test(x.signer.certificate)) { if (c.signer && c.signer.certificate !== x.signer.certificate) this.note("signer_changed", null, x.camera); c.signer = { maker: x.signer.maker.slice(0, 60), serial: x.signer.serial.slice(0, 60), certificate: x.signer.certificate, known: x.signer.known }; } const r = this.recorders.find((q) => q.id === c.recorder); if (r) r.used += x.bytes; return { ok: true, id };
  }
  // ---- video a camera signed itself
  /** What the camera's own signature says about the last day: nothing signed, all fits, or the first moment it does not. */
  signature(camera: string): { state: "none" | "right" | "changed" | "missing" | "stopped"; at: number; signer: "maker" | "you" | "unknown" | "other" } {
    const c = this.camera(camera)!, L = this.pieces.filter((p) => p.camera === camera && !p.gone && p.end > this.now() - CM_DAY), bad = L.find((p) => p.signed === "changed") ?? L.find((p) => p.signed === "missing"), had = L.some((p) => p.signed);
    const state = !c.signer ? "none" : bad ? (bad.signed as "changed" | "missing") : had && !L.slice(-3).some((p) => p.signed) ? "stopped" : had ? "right" : "none";
    return { state, at: bad?.start ?? 0, signer: !c.signer ? "unknown" : c.trusts ? (c.trusts === c.signer.certificate ? "you" : "other") : c.signer.known ? "maker" : "unknown" };
  }
  /** A person compared the certificate's fingerprint with the one on the camera's own page. From then on any other certificate is told. */
  trustSigner(camera: string, certificate: string, by: string): CmRes { const c = this.camera(camera); if (!c) return cmNo("no_camera"); if (!this.may(by, "set_up")) return cmNo("not_allowed"); if (c.signer?.certificate !== certificate) return cmNo("certificate"); c.trusts = certificate; this.note("signer_trusted", by, camera); return { ok: true, id: camera }; }
  missing(camera: string, from: number, until: number): [number, number][] { return cvGaps(this.pieces.filter((p) => p.camera === camera && !p.gone).map((p) => [p.start, p.end] as const), from, until); }
  /** Is the video of a camera as it was written? The first piece that was changed or taken out, or null. Video that
   *  was deleted leaves its fingerprint in the chain, so deleting is never mistaken for changing. */
  broken(camera: string): string | null { const L = this.pieces.filter((p) => p.camera === camera), start = this.first.get(camera); let before = start ?? ""; for (const p of L) { if (cvSeal(this.key, before, p.camera, p.start, p.end, p.digest) !== p.seal) return p.id; before = p.seal; } return null; }

  /** A recorder says it is there. */
  beat(recorder: string): CmRes { const r = this.recorders.find((q) => q.id === recorder), t = this.now(); if (!r) return cmNo("no_recorder"); if (t - r.beat > CCTV_RULES.record.silent_s) r.back = t; r.beat = t; return { ok: true, id: recorder }; }
  quiet(recorder: string): boolean { return this.now() - this.recorders.find((r) => r.id === recorder)!.beat > CCTV_RULES.record.silent_s; }
  /** Moves cameras off a quiet recorder to a spare with room, and back when their own has been steady again. */
  watchRecorders(): void {
    const t = this.now();
    for (const c of this.cameras) {
      const r = this.recorders.find((q) => q.id === c.recorder); if (!r) continue;
      if (this.quiet(r.id)) { const s = this.recorders.find((q) => q.spare && q.site === c.site && q.id !== r.id && !this.quiet(q.id) && this.on(q.id) < q.room); if (s) { c.recorder = s.id; this.note("recorder_moved", null, `${c.id}:${s.id}`); } }
      else if (c.home && c.home !== c.recorder) { const h = this.recorders.find((q) => q.id === c.home)!; if (!this.quiet(h.id) && h.back !== null && t - h.back >= CCTV_RULES.record.spare_back_s && this.on(h.id) < h.room) { c.recorder = h.id; this.note("recorder_back", null, `${c.id}:${h.id}`); } }
    }
  }

  // ---- how long it is kept
  keepDays(site: string): number { return cvKeepDays(this.site(site)!.keep_days, this.law.keep_days); }
  private locked(p: CmPiece): boolean { const t = this.now(); return this.locks.some((l) => l.ended === null && t < l.until && l.cameras.includes(p.camera) && p.start < l.end && l.start < p.end); }
  /** The video goes; its fingerprint stays in the chain until everything before it is gone too. */
  private drop(p: CmPiece, why: NonNullable<CmPiece["gone"]>): void { p.gone = why; const r = this.recorders.find((q) => q.id === p.recorder); if (r) r.used -= p.bytes; }
  private trim(): void { for (const c of this.cameras) for (;;) { const p = this.pieces.find((q) => q.camera === c.id); if (!p?.gone) break; this.first.set(c.id, p.seal); this.pieces.splice(this.pieces.indexOf(p), 1); } }
  /** Deletes what is over its time, and on a full disk the oldest unlocked video first. Returns how many pieces went. */
  tidy(): number {
    const t = this.now(); let n = 0;
    for (const p of this.pieces) if (!p.gone && t - p.end >= this.keepDays(this.camera(p.camera)!.site) * CM_DAY && !this.locked(p)) { this.drop(p, "time"); n++; }
    for (const r of this.recorders) {
      const warn = r.disk * CCTV_RULES.record.disk_warn_bp; if (r.used * 10_000 >= warn) { if (!this.warned.has(r.id)) { this.warned.add(r.id); this.note("disk_warned", null, r.id); } } else this.warned.delete(r.id);
      for (const p of this.pieces.filter((q) => q.recorder === r.id && !q.gone && !this.locked(q)).sort((a, b) => a.start - b.start)) { if (r.used <= r.disk) break; this.drop(p, "full"); n++; }
    }
    this.trim(); if (n) this.note("video_deleted", null, String(n)); return n;
  }
  /** Before buying or changing anything: what a site writes in a day and how many days fit. */
  forecast(recorder: string): { daily: number; days: number | null; enough: boolean } { const r = this.recorders.find((q) => q.id === recorder)!, daily = this.cameras.filter((c) => c.recorder === recorder && !c.off).reduce((n, c) => n + cvBytesADay(c.kbps, 1440, c.share_bp), 0), days = cvDaysOnDisk(r.disk, daily); return { daily, days, enough: days === null || days >= this.keepDays(r.site) }; }

  /** How many days a site keeps video: from one to the register's most, and never longer than the country allows. */
  setKeep(site: string, days: number, by: string): CmRes { const s = this.site(site); if (!s) return cmNo("no_site"); if (!this.may(by, "manage")) return cmNo("not_allowed"); if (!cmOk(days) || !days || days > cvKeepDays(CCTV_RULES.keep.days_max, this.law.keep_days)) return cmNo("days"); s.keep_days = days; this.note("keep_set", by, site); return { ok: true }; }

  // ---- evidence
  lock(x: { cameras: string[]; start: number; end: number; days: number; reason: string }, by: string): CmRes {
    if (!this.may(by, "decide")) return cmNo("not_allowed"); if (!x.reason.trim()) return cmNo("reason_missing"); if (!x.cameras.length || x.cameras.some((c) => !this.camera(c))) return cmNo("no_camera"); if (![x.start, x.end, x.days].every(cmOk) || x.end <= x.start || !x.days || x.days > CCTV_RULES.evidence.lock_days_max) return cmNo("times");
    const id = this.id("ck"); this.locks.push({ id, cameras: [...x.cameras], start: x.start, end: x.end, until: this.now() + x.days * CM_DAY, reason: x.reason.trim(), by, ended: null }); this.note("locked", by, id); return { ok: true, id };
  }
  /** Ended before its time only by somebody who did not set it. */
  unlock(id: string, reason: string, by: string): CmRes { const l = this.locks.find((q) => q.id === id); if (!l || l.ended !== null) return cmNo("no_lock"); if (!this.may(by, "decide")) return cmNo("not_allowed"); if (l.by === by) return cmNo("needs_second"); if (!reason.trim()) return cmNo("reason_missing"); l.ended = this.now(); this.note("unlocked", by, id); return { ok: true, id }; }
  /** A sealed pack: which pieces, their fingerprints, what is missing, and why it was made. Bystanders are blurred unless a manager
   *  writes why not. Nothing is exported from a camera whose video was changed. */
  pack(x: { cameras: string[]; start: number; end: number; reason: string; clear_why?: string; only?: string }, by: string, second: string | null = null): CmRes {
    if (!x.reason.trim()) return cmNo("reason_missing"); if (![x.start, x.end].every(cmOk) || x.end <= x.start || x.end > this.now()) return cmNo("times"); if (!x.cameras.length || x.cameras.some((c) => !this.camera(c))) return cmNo("no_camera");
    if (x.cameras.some((c) => !this.can(by, c, "export"))) { this.note("refused", by, "export"); return cmNo("not_allowed"); } if (x.cameras.some((c) => this.site(this.camera(c)!.site)!.two) && (!second || second === by || x.cameras.some((c) => !this.can(second, c, "export")))) return cmNo("needs_second");
    const clear = x.clear_why?.trim() ?? ""; if (clear && !this.may(by, "decide")) return cmNo("needs_manager"); if (x.cameras.some((c) => this.broken(c))) return cmNo("video_changed");
    const L = this.pieces.filter((p) => x.cameras.includes(p.camera) && !p.gone && p.start < x.end && x.start < p.end).sort((a, b) => a.start - b.start || (a.camera < b.camera ? -1 : 1)); if (!L.length) return cmNo("nothing_recorded");
    const id = this.id("ce"), pieces = L.map((p) => ({ id: p.id, digest: p.digest })), missing = x.cameras.flatMap((c) => this.missing(c, x.start, x.end).map(([from, to]) => ({ camera: c, from, to })));
    this.packs.push({ id, cameras: [...x.cameras], start: x.start, end: x.end, reason: x.reason.trim(), blur: !clear, clear_why: clear, only: x.only?.trim() ?? "", by, second, t: this.now(), pieces, missing, print: this.print(id, pieces, missing), signed: { right: L.filter((p) => p.signed === "right").length, wrong: L.filter((p) => p.signed === "changed" || p.signed === "missing").length, none: L.filter((p) => !p.signed).length }, hands: [] }); this.note("exported", by, id); return { ok: true, id };
  }
  private print(id: string, pieces: CmPack["pieces"], missing: CmPack["missing"]): string { return shaHex(sha256(shaUtf8(`${this.key}|${id}|${pieces.map((p) => p.digest).join(",")}|${missing.map((m) => `${m.camera}:${m.from}-${m.to}`).join(",")}`))); }
  /** Is a pack exactly as it was made? Anybody holding it may ask. */
  genuine(p: CmPack): boolean { return this.print(p.id, p.pieces, p.missing) === p.print; }
  hand(pack: string, to: string, by: string): CmRes { const p = this.packs.find((q) => q.id === pack); if (!p) return cmNo("no_pack"); const has = p.hands.at(-1)?.to ?? p.by; if (has !== by) return cmNo("not_yours"); if (!to.trim()) return cmNo("name_missing"); p.hands.push({ who: by, to: to.trim(), t: this.now() }); this.note("handed_over", by, pack); return { ok: true, id: pack }; }
  /** A link that ends. The code is given once and kept only as its fingerprint; the viewer's name stays on the picture. */
  share(pack: string, viewer: string, hours: number, code: string, by: string): CmRes {
    const p = this.packs.find((q) => q.id === pack); if (!p) return cmNo("no_pack"); if (p.cameras.some((c) => !this.can(by, c, "export"))) return cmNo("not_allowed"); if (!viewer.trim()) return cmNo("name_missing"); if (!cmOk(hours) || !hours || hours > CCTV_RULES.evidence.share_hours_max) return cmNo("times"); if (code.length < 16) return cmNo("code");
    const id = this.id("cx"); this.shares.push({ id, pack, code: shaHex(sha256(shaUtf8(code))), viewer: viewer.trim(), until: this.now() + hours * 3_600, stopped: false, opened: [] }); this.note("shared", by, id); return { ok: true, id };
  }
  openShare(code: string): CmRes & { viewer?: string } { const d = shaHex(sha256(shaUtf8(code))), s = this.shares.find((q) => q.code === d); if (!s || s.stopped || this.now() >= s.until) return cmNo("ended"); s.opened.push(this.now()); this.note("share_opened", null, s.id); return { ok: true, id: s.pack, viewer: s.viewer }; }
  stopShare(id: string, by: string): CmRes { const s = this.shares.find((q) => q.id === id); if (!s || s.stopped) return cmNo("ended"); if (!this.may(by, "operate")) return cmNo("not_allowed"); s.stopped = true; this.note("share_stopped", by, id); return { ok: true, id }; }

  // ---- requests from people
  ask(x: { site: string; kind: CmRequest["kind"]; cameras: string[]; start: number; end: number }): CmRes { if (!this.site(x.site)) return cmNo("no_site"); if (!x.cameras.length || x.cameras.some((c) => this.camera(c)?.site !== x.site)) return cmNo("no_camera"); if (![x.start, x.end].every(cmOk) || x.end <= x.start) return cmNo("times"); const id = this.id("cq"), t = this.now(); this.requests.push({ id, site: x.site, kind: x.kind, cameras: [...x.cameras], start: x.start, end: x.end, asked: t, due: t + (this.law.request_days ?? CCTV_RULES.requests.days_default) * CM_DAY, state: "asked", answer: "", by: null, left: 0 }); this.note("request_asked", null, id); return { ok: true, id }; }
  late(): string[] { return this.requests.filter((r) => r.state === "asked" && this.now() >= r.due).map((r) => r.id); }
  /** Yes or no, always with words for the person. Locked video stays, and how much stayed is part of the answer. */
  answer(id: string, yes: boolean, words: string, by: string): CmRes & { left?: number } {
    const r = this.requests.find((q) => q.id === id); if (!r || r.state !== "asked") return cmNo("no_request"); if (!this.may(by, "decide")) return cmNo("not_allowed"); if (!words.trim()) return cmNo("reason_missing");
    if (yes && r.kind === "remove") for (const p of this.pieces.filter((q) => r.cameras.includes(q.camera) && !q.gone && q.start < r.end && r.start < q.end)) { if (this.locked(p)) r.left++; else this.drop(p, "asked"); }
    this.trim();
    r.state = yes ? "done" : "refused"; r.answer = words.trim(); r.by = by; this.note("request_answered", by, id); return { ok: true, id, left: r.left };
  }

  // ---- health
  health(camera: string, state: CmHealth): CmRes { const c = this.camera(camera); if (!c) return cmNo("no_camera"); if (c.at.state !== state) c.at = { state, t: this.now() }; return { ok: true, id: camera }; }
  problems(site: string): { camera: string; what: CvProblem }[] { return this.cameras.filter((c) => c.site === site && !c.off).flatMap((c) => [...(c.at.state === "ok" ? [] : [c.at.state]), ...(c.weak_password ? ["weak_password" as const] : []), ...(c.old_software ? ["old_software" as const] : []), ...(["changed", "stopped"].includes(this.signature(c.id).state) || this.signature(c.id).signer === "other" ? ["signature" as const] : [])].map((what) => ({ camera: c.id, what }))).sort((a, b) => CCTV_RULES.health.cost[b.what] - CCTV_RULES.health.cost[a.what]); }
  score(site: string): number { return cvScore(this.problems(site).map((p) => p.what), this.cameras.filter((c) => c.site === site && !c.off).length); }
}
