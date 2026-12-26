/** LynkCCTV beyond one camera (CCTV UPDATE, master blueprint section 89; catalog/cctv.v1.json): plates on a list, finding a moment,
 *  following something from camera to camera, moving a camera, a wall of screens, till sales on the video, and sharing with a
 *  monitoring company or a neighbour. It stands on LiveCameras and LiveCameraAlarms. What it finds is Please check, for a person. */
import { clAlike, clOk } from "./camlooks.js";
import { ckEmpty, ckFits, ckRead, type CkQuery } from "./camask.js";
import { CCTV_RULES } from "./cctv.generated.js";
import { cvInside } from "./cctv.js";
import type { CvPoint } from "./cctv.js";
import { cmNo, type CmTool, cmOk } from "./camlive.js";
import type { CmRes } from "./camlive.js";
import type { CaSeen, LiveCameraAlarms } from "./camalarmlive.js";
import { gtPlateCode, gtPlateNear } from "./gate.js";

export interface CwSeen { id: string; camera: string; from: number; to: number; kind: CaSeen; colour: string | null; at: CvPoint; plate: string | null; end: CvPoint; sub?: string | null; look?: number[] | null }
export interface CwPlate { id: string; code: string; note: string; from: number; until: number; by: string }
export interface CwMatch { id: string; camera: string; t: number; list: string; sure: boolean; state: "check" | "yes" | "no"; by: string | null }
export interface CwWall { id: string; site: string; name: string; cameras: string[]; alarm: { id: string; camera: string; until: number } | null }
export interface CwOutside { id: string; who: string; kind: "monitoring" | "neighbour" | "responders"; cameras: string[]; live: boolean; alarms: boolean; until: number; by: string; ended: boolean }
export interface CwSale { id: string; camera: string; t: number; kind: (typeof CCTV_RULES.sales.kinds)[number]; ref: string }

export class LiveCameraWatch {
  seen: CwSeen[] = [];
  plates: CwPlate[] = [];
  matches: CwMatch[] = [];
  walls: CwWall[] = [];
  outside: CwOutside[] = [];
  sales: CwSale[] = [];
  /** Cameras next to each other and how many seconds it takes at least and at most to get from one to the other. */
  near: { a: string; b: string; least_s: number; most_s: number }[] = [];
  moving: Record<string, { who: string; rank: (typeof CCTV_RULES.ptz.order)[number]; t: number } | undefined> = {};
  tills: Record<string, CvPoint[]> = {};
  faces: { on: boolean; what_for: string; by: string } = { on: false, what_for: "", by: "" };
  constructor(public a: LiveCameraAlarms, private key: string) {}

  /** Told of every new sighting (alerts in the owner's own words). */
  heard: ((s: CwSeen) => void)[] = [];

  // ---- what was seen, so a moment can be found
  add(x: Omit<CwSeen, "id" | "plate" | "end"> & { id: string; plate?: string; end?: CvPoint; sure?: number }): CmRes {
    const c = this.a.c, cam = c.camera(x.camera); if (!cam) return cmNo("no_camera"); if (this.seen.some((s) => s.id === x.id)) return { ok: true, id: x.id }; if (![x.from, x.to].every(cmOk) || x.to < x.from || x.to > c.now()) return cmNo("times"); if (c.hidden(x.camera, x.at)) return cmNo("masked");
    const reads = c.has("plates") && !!x.plate, plate = reads ? gtPlateCode(this.key, x.plate!) : null; this.seen.push({ id: x.id, camera: x.camera, from: x.from, to: x.to, kind: x.kind, colour: x.colour, at: x.at, end: x.end ?? x.at, plate, sub: x.sub ?? null, look: clOk(x.look) ? [...x.look] : null }); for (const f of this.heard) f(this.seen.at(-1)!); if (reads) this.compare(x.camera, x.plate!, plate, x.from, x.sure ?? 100); return { ok: true, id: x.id };
  }
  /** "A red car at the gate yesterday afternoon", after the words were turned into what they mean. Only cameras this person may see
   *  recorded, newest first; a search is written down as a look. */
  find(q: { kind?: CaSeen; colour?: string; cameras?: string[]; from: number; until: number; plate?: string; inside?: CvPoint[] }, by: string): CwSeen[] | null {
    const c = this.a.c; if (!c.has("search")) return null; const code = q.plate ? gtPlateCode(this.key, q.plate) : null, may = c.cameras.filter((x) => (!q.cameras || q.cameras.includes(x.id)) && c.can(by, x.id, "recorded")).map((x) => x.id); c.note("looked", by, `find:${may.length}`);
    return this.seen.filter((s) => may.includes(s.camera) && s.from < q.until && q.from <= s.to && (!q.kind || s.kind === q.kind) && (!q.colour || s.colour === q.colour) && (!q.plate || s.plate === code) && (!q.inside || cvInside(q.inside, s.at))).sort((x, y) => y.from - x.from || (x.id < y.id ? -1 : 1));
  }
  /** The same search in the person's own words (ts/src/camask.ts): what was understood comes back with what was found, newest first. Only
   *  cameras this person may see recorded; one search is one look in the log. Nothing understood finds nothing, never everything. */
  ask(text: string, lang: string, by: string, days = 30): { q: CkQuery; found: CwSeen[] } | null {
    const c = this.a.c, now = c.now(), q = ckRead(text, lang), all = ckEmpty(q) ? [] : this.find({ from: now - days * 86_400, until: now + 1 }, by); return all && { q, found: all.filter((s) => ckFits(q, s, now, c.offset)) };
  }
  /** Where it may have gone next: the same kind and colour on a camera next to it, within the time it takes to get there. Only
   *  possibilities for a person to look at, never a claim that it is the same one. */
  next(id: string, by: string): { id: string; same_plate: boolean }[] {
    const s = this.seen.find((x) => x.id === id), c = this.a.c; if (!s || !c.can(by, s.camera, "recorded")) return []; c.note("looked", by, `follow:${s.camera}`);
    return this.seen.flatMap((x) => { const l = this.near.find((n) => (n.a === s.camera && n.b === x.camera) || (n.b === s.camera && n.a === x.camera)), gap = x.from - s.to; if (!l || x.kind !== s.kind || gap < l.least_s || gap > l.most_s || !c.can(by, x.camera, "recorded")) return []; if (s.plate && x.plate) return s.plate === x.plate ? [{ id: x.id, same_plate: true, gap }] : []; const same = clAlike(s.look, x.look); if (same !== null && same < CCTV_RULES.alike.other_bp) return []; return s.colour && x.colour && s.colour !== x.colour ? [] : [{ id: x.id, same_plate: false, gap }]; })
      .sort((x, y) => Number(y.same_plate) - Number(x.same_plate) || x.gap - y.gap).slice(0, CCTV_RULES.follow.most).map(({ id, same_plate }) => ({ id, same_plate }));
  }

  /** What looks the same as something already found, or as the look of a picture somebody brought (services/camera_eyes.py of_picture): the
   *  nearest first, only on cameras this person may see recorded. "Looks the same", never "is the same". */
  alike(of: string | { kind: CaSeen; look: readonly number[] }, by: string, days = 30): { id: string; same_bp: number }[] | null {
    const c = this.a.c, now = c.now(), s = typeof of === "string" ? this.seen.find((x) => x.id === of) : null, look = typeof of === "string" ? s?.look : of.look, kind = typeof of === "string" ? s?.kind : of.kind; if (!c.has("search") || !clOk(look) || !kind || (s && !c.can(by, s.camera, "recorded"))) return null;
    const all = this.find({ kind, from: now - days * 86_400, until: now + 1 }, by) ?? []; return all.filter((x) => x.id !== s?.id && !(s?.sub && x.sub && s.sub !== x.sub)).map((x) => ({ id: x.id, same_bp: clAlike(look, x.look) ?? 0, from: x.from })).filter((x) => x.same_bp >= CCTV_RULES.alike.same_bp).sort((x, y) => y.same_bp - x.same_bp || y.from - x.from || (x.id < y.id ? -1 : 1)).slice(0, CCTV_RULES.alike.most).map(({ id, same_bp }) => ({ id, same_bp }));
  }

  // ---- plates somebody asked to look out for
  lookOut(x: { plate: string; note: string; until: number }, by: string): CmRes { const c = this.a.c, code = gtPlateCode(this.key, x.plate); if (!c.has("plates")) return cmNo("higher_plan"); if (!c.may(by, "manage")) return cmNo("not_allowed"); if (!code) return cmNo("plate"); if (!x.note.trim()) return cmNo("reason_missing"); if (!cmOk(x.until) || x.until <= c.now()) return cmNo("times"); if (this.plates.some((p) => p.code === code && c.now() < p.until)) return cmNo("already"); const id = c.id("cl"); this.plates.push({ id, code, note: x.note.trim(), from: c.now(), until: x.until, by }); c.note("list_changed", by, id); return { ok: true, id }; }
  private compare(camera: string, plate: string, code: string | null, t: number, sure: number): void {
    const L = this.plates.filter((p) => t >= p.from && t < p.until), hit = L.find((p) => p.code === code), near = hit ? undefined : L.find((p) => gtPlateNear(this.key, plate).includes(p.code)), p = hit ?? near; if (!p || this.matches.some((m) => m.list === p.id && m.camera === camera && t - m.t < CCTV_RULES.alarm.quiet_s)) return;
    this.matches.push({ id: this.a.c.id("cm"), camera, t, list: p.id, sure: !!hit && sure >= 90, state: "check", by: null });
  }
  /** A person looked. Until then a match changes nothing and stops nobody. */
  settle(id: string, yes: boolean, by: string): CmRes { const m = this.matches.find((q) => q.id === id); if (!m || m.state !== "check") return cmNo("no_match"); if (!this.a.c.may(by, "operate")) return cmNo("not_allowed"); m.state = yes ? "yes" : "no"; m.by = by; return { ok: true, id }; }

  // ---- faces: off until everything about it is right
  setFaces(on: boolean, whatFor: string, by: string): CmRes { const c = this.a.c; if (on && c.law.faces !== true) return cmNo("law"); if (c.role(by) !== "owner") return cmNo("not_allowed"); if (on && !c.has("faces")) return cmNo("higher_plan"); if (on && !whatFor.trim()) return cmNo("reason_missing"); if (on && !c.sites.every((s) => s.signs)) return cmNo("signs"); this.faces = { on, what_for: on ? whatFor.trim() : "", by }; c.note("faces_set", by, String(on)); return { ok: true }; }

  // ---- moving a camera: an alarm first, then a manager, then an operator; a tour only when nobody needs it
  move(camera: string, by: string, forAlarm = false): CmRes & { who?: string } {
    const c = this.a.c, cam = c.camera(camera), t = c.now(); if (!cam?.ptz) return cmNo("cannot_move"); if (!c.has("ptz")) return cmNo("higher_plan"); const rank = by === "tour" ? "tour" as const : !c.may(by, "operate") || !c.can(by, camera, "live") ? null : forAlarm && this.a.list(cam.site).some((x) => x.camera === camera) ? "alarm" as const : c.may(by, "manage") ? "manager" as const : "operator" as const; if (!rank) return cmNo("not_allowed");
    const m = this.moving[camera], O = CCTV_RULES.ptz.order; if (m && m.who !== by && t - m.t < CCTV_RULES.ptz.hold_s && O.indexOf(rank) >= O.indexOf(m.rank)) return { ok: false, why: "in_use", who: m.who }; this.moving[camera] = { who: by, rank, t }; return { ok: true };
  }

  // ---- speaking through a camera, its siren and its lights
  private using: { camera: string; tool: CmTool; who: string; until: number }[] = [];
  /** Who uses it now, and until when; null when nobody does or its time is over. */
  used(camera: string, tool: CmTool): { who: string; until: number } | null { const u = this.using.find((x) => x.camera === camera && x.tool === tool); return u && u.until > this.a.c.now() ? { who: u.who, until: u.until } : null; }
  /** Nothing on a site with an open silent alarm makes a sound or a light. A siren in an open shop is a manager's or the owner's. One
   *  person speaks at a time. Each stops by itself. */
  use(camera: string, tool: CmTool, by: string): CmRes & { who?: string } {
    const c = this.a.c, cam = c.camera(camera); if (!cam || !cam.tools.includes(tool)) return cmNo("cannot"); if (!c.may(by, "operate") || !c.can(by, camera, "live")) return cmNo("not_allowed"); if (cam.at.state === "offline") return cmNo("offline");
    if (this.a.alarms.some((x) => x.site === cam.site && x.quiet && !x.done)) return cmNo("silent"); if (tool === "siren" && c.mode(cam.site) === "open" && !c.may(by, "manage")) return cmNo("needs_manager");
    const u = this.used(camera, tool); if (tool === "talk" && u && u.who !== by) return { ok: false, why: "in_use", who: u.who };
    this.using = [...this.using.filter((x) => !(x.camera === camera && x.tool === tool)), { camera, tool, who: by, until: c.now() + CCTV_RULES.tools.stops_s[tool] }]; c.note("tool_on", by, `${camera}:${tool}`); return { ok: true };
  }
  /** Anybody who may use it stops it; only the speaker or a manager stops somebody speaking. */
  off(camera: string, tool: CmTool, by: string): CmRes {
    const c = this.a.c, u = this.used(camera, tool); if (!u) return { ok: true }; if (!c.may(by, "operate") || !c.can(by, camera, "live") || (tool === "talk" && u.who !== by && !c.may(by, "manage"))) return cmNo("not_allowed");
    this.using = this.using.filter((x) => !(x.camera === camera && x.tool === tool)); c.note("tool_off", by, `${camera}:${tool}`); return { ok: true };
  }

  // ---- a wall of screens
  addWall(site: string, name: string, cameras: string[], by: string): CmRes { const c = this.a.c, cap = c.limit("wall_screens"); if (!c.may(by, "manage")) return cmNo("not_allowed"); if (cap !== null && this.walls.length >= cap) return cmNo("higher_plan"); if (cameras.some((x) => c.camera(x)?.site !== site || c.camera(x)?.place === "private")) return cmNo("no_camera"); const id = c.id("cw"); this.walls.push({ id, site, name, cameras: [...cameras], alarm: null }); return { ok: true, id }; }
  /** What a wall shows now: the camera of the worst open alarm for a while, then its own cameras again. */
  shows(wall: string): string[] { const w = this.walls.find((q) => q.id === wall)!, t = this.a.c.now(), A = this.a.list(w.site, true).find((x) => x.camera && this.a.c.camera(x.camera)!.place !== "private" && x.level !== "care" && t - x.last < CCTV_RULES.wall.alarm_s); w.alarm = A ? { id: A.id, camera: A.camera!, until: A.last + CCTV_RULES.wall.alarm_s } : null; return A ? [A.camera!, ...w.cameras.filter((x) => x !== A.camera)].slice(0, Math.max(1, w.cameras.length)) : [...w.cameras]; }

  // ---- till sales beside the picture
  sale(x: CwSale): CmRes { if (!this.a.c.has("sales")) return cmNo("higher_plan"); if (!this.a.c.camera(x.camera)) return cmNo("no_camera"); if (!this.sales.some((s) => s.id === x.id)) this.sales.push({ ...x }); return { ok: true, id: x.id }; }
  /** Refunds, voids and an opened drawer with nobody in front of the till: Please check, never an accusation. When the camera was not
   *  working then, it says so instead. */
  odd(from: number, until: number): { sale: string; why: "nobody_there" | "no_picture" }[] { const W = CCTV_RULES.sales.window_s; return this.sales.filter((s) => s.kind !== "sale" && s.t >= from && s.t < until).flatMap((s): { sale: string; why: "nobody_there" | "no_picture" }[] => { if (this.a.c.missing(s.camera, s.t - W, s.t + W).length) return [{ sale: s.id, why: "no_picture" }]; const area = this.tills[s.camera]; return area && !this.seen.some((x) => x.camera === s.camera && x.kind === "person" && x.from <= s.t + W && s.t - W <= x.to && (cvInside(area, x.at) || cvInside(area, x.end))) ? [{ sale: s.id, why: "nobody_there" }] : []; }); }

  // ---- people outside: a monitoring company, a neighbour, the emergency services
  open(x: { who: string; kind: CwOutside["kind"]; cameras: string[]; live?: boolean; alarms?: boolean; until: number }, by: string): CmRes { const c = this.a.c; if (c.role(by) !== "owner") return cmNo("not_allowed"); if (x.kind === "monitoring" && !c.has("outside")) return cmNo("higher_plan"); if (!x.cameras.length || x.cameras.some((k) => !c.camera(k) || c.camera(k)!.place !== "public")) return cmNo("no_camera"); if (!cmOk(x.until) || x.until <= c.now()) return cmNo("times"); const id = c.id("co"); this.outside.push({ id, who: x.who, kind: x.kind, cameras: [...x.cameras], live: x.live ?? true, alarms: x.alarms ?? false, until: x.until, by, ended: false }); c.note("access_given", by, id); return { ok: true, id }; }
  stop(id: string, by: string): CmRes { const o = this.outside.find((q) => q.id === id); if (!o || o.ended) return cmNo("ended"); if (this.a.c.role(by) !== "owner") return cmNo("not_allowed"); o.ended = true; this.a.c.note("access_ended", by, id); return { ok: true, id }; }
  /** What an outsider sees of this owner: only what was opened, only until it ends, and the owner can read every look. */
  outsider(who: string): { live: string[]; alarms: string[] } { const c = this.a.c, t = c.now(), L = this.outside.filter((o) => o.who === who && !o.ended && t < o.until), live = [...new Set(L.filter((o) => o.live).flatMap((o) => o.cameras))], al = new Set(L.filter((o) => o.alarms).flatMap((o) => o.cameras)); c.note(L.length ? "looked" : "refused", who, "outside"); return { live, alarms: this.a.list(null).filter((a) => a.camera && al.has(a.camera)).map((a) => a.id) }; }
}
