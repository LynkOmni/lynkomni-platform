/** LynkCCTV's alarms (CCTV UPDATE, master blueprint section 89; catalog/cctv.v1.json alarm): what a camera or the on-site box saw
 *  becomes one alarm with its clip, somebody answers it, somebody closes it, and nobody is called for a cat. Works on the site with
 *  no connection. It stands on LiveCameras. A detection says what kind of thing moved where, never who it was. */
import { CCTV_RULES } from "./cctv.generated.js";
import { cvCrossed, cvInside, cvShapeProblem } from "./cctv.js";
import type { CvPoint } from "./cctv.js";
import { cmNo, cmOk } from "./camlive.js";
import type { CmHealth, CmMode, CmRes, LiveCameras } from "./camlive.js";

export type CaKind = (typeof CCTV_RULES.alarm_kinds)[number];
export type CaZoneKind = (typeof CCTV_RULES.zones)[number];
export type CaSeen = (typeof CCTV_RULES.seen_kinds)[number];
export type CaLevel = keyof typeof CCTV_RULES.levels;
/** An area or a line drawn on one camera. min_s: how long before it counts. most: how many people are too many. */
export interface CaZone { id: string; camera: string; kind: CaZoneKind; points: CvPoint[]; looks_for: CaSeen[]; modes: CmMode[]; min_s: number; most: number; way: "in" | "out" | null; on: boolean; /** Only between these minutes of the day; over midnight when the first is later. */ between?: readonly [number, number] | null }
export interface CaSight { id: string; camera: string; t: number; track: string; kind: CaSeen; at: CvPoint; sure: number; by?: string; trial?: boolean; lies?: number; lies_trial?: boolean; /** Going over a wall or a fence, as the recognition thinks; on trial until it is measured. */ climbs?: boolean }
/** Why an alarm called: what was seen, how sure, which model or camera said so, and the zone whose rule called. For inspectors, beside what the person decided. */
export interface CaWhy { kind: CaSeen; sure: number; by: string; zone: string; at?: CvPoint }
/** What wrong alarms taught about one spot of one camera: how sure LynkCCTV must be there for this kind of thing. */
export interface CaTaught { camera: string; kind: CaSeen; cell: string; wrong: number; most: number }
export interface CaAlarm { id: string; site: string; camera: string | null; zone: string | null; kind: CaKind; level: CaLevel; t: number; last: number; clip: [from: number, to: number] | null; times: number; asked: { who: string; t: number }[]; seen: { by: string; t: number } | null; going: { who: string; t: number; there: number | null } | null; done: { by: string; t: number; what: (typeof CCTV_RULES.alarm.outcomes)[number]; note: string } | null; quiet: boolean; from: string | null; why: CaWhy | null }

export class LiveCameraAlarms {
  zones: CaZone[] = [];
  alarms: CaAlarm[] = [];
  /** Who is asked first, second and so on, for each site. */
  answers: Record<string, string[]> = {};
  counted: { camera: string; zone: string; t: number; way: "in" | "out"; kind: CaSeen }[] = [];
  evacuating: Record<string, { t: number; by: string } | undefined> = {};
  private known = new Set<string>();
  private last = new Map<string, CaSight>();
  private since = new Map<string, number>();
  constructor(public c: LiveCameras) {}

  addZone(x: { camera: string; kind: CaZoneKind; points: CvPoint[]; looks_for?: CaSeen[]; modes?: CmMode[]; min_s?: number; most?: number; way?: "in" | "out" }, by: string): CmRes {
    const cam = this.c.camera(x.camera); if (!cam) return cmNo("no_camera"); if (!this.c.may(by, "set_up")) return cmNo("not_allowed"); if (x.kind !== "motion" && x.kind !== "line" && !this.c.has(x.kind === "crowd" ? "crowd" : "perimeter")) return cmNo("higher_plan");
    if (x.kind === "line" ? x.points.length !== 2 || !x.points.flat().every((n) => cmOk(n) && n <= CCTV_RULES.frame) : cvShapeProblem(x.points)) return cmNo("shape"); if (!cmOk(x.min_s ?? 0) || !cmOk(x.most ?? 0) || (x.kind === "crowd" && !x.most)) return cmNo("not_whole");
    const id = this.c.id("cz"); this.zones.push({ id, camera: x.camera, kind: x.kind, points: x.points, looks_for: x.looks_for ?? ["person", "vehicle"], modes: x.modes ?? (x.kind === "intrusion" || x.kind === "motion" ? ["closed", "away"] : ["open", "closed", "away"]), min_s: x.min_s ?? 0, most: x.most ?? 0, way: x.way ?? null, on: true }); return { ok: true, id };
  }
  /** On, off, when it calls, and between which minutes of the day. */
  setZone(id: string, x: { on?: boolean; modes?: CmMode[]; between?: readonly [number, number] | null }, by: string): CmRes {
    const z = this.zones.find((q) => q.id === id); if (!z) return cmNo("not_found"); if (!this.c.may(by, "set_up")) return cmNo("not_allowed"); if (x.modes && !x.modes.length) return cmNo("times"); if (x.between && (x.between.some((n) => !cmOk(n) || n > 1439) || x.between[0] === x.between[1])) return cmNo("times");
    Object.assign(z, x); this.c.note("camera_changed", by, z.camera); return { ok: true, id };
  }
  removeZone(id: string, by: string): CmRes { const z = this.zones.find((q) => q.id === id); if (!z) return cmNo("not_found"); if (!this.c.may(by, "set_up")) return cmNo("not_allowed"); this.zones = this.zones.filter((q) => q !== z); this.c.note("camera_changed", by, z.camera); return { ok: true, id }; }
  private inTime(z: CaZone, t: number): boolean { const b = z.between; if (!b) return true; const m = Math.floor((((t + this.c.offset) % 86_400) + 86_400) % 86_400 / 60); return b[0] < b[1] ? m >= b[0] && m < b[1] : m >= b[0] || m < b[1]; }
  /** Who is told for a place, the first one first. Somebody must always be there. */
  setAnswers(site: string, who: readonly string[], by: string): CmRes { if (!this.c.site(site)) return cmNo("no_site"); if (!this.c.may(by, "manage")) return cmNo("not_allowed"); if (!who.length) return cmNo("last_one"); if (who.some((p) => !this.c.may(p, "operate"))) return cmNo("no_person"); this.answers[site] = [...new Set(who)]; this.c.note("camera_changed", by, site); return { ok: true, id: site }; }
  private rests: Record<string, number> = {};
  /** Somebody does not want to be called for an hour. Urgent alarms still come, and everything does when nobody else is left. */
  rest(who: string, on: boolean): number { if (on) this.rests[who] = this.c.now() + 3_600; else delete this.rests[who]; return this.rests[who] ?? 0; }
  resting(who: string): number { const u = this.rests[who] ?? 0; return u > this.c.now() ? u : 0; }
  /** The people asked about one alarm now, in their order. */
  asks(a: Pick<CaAlarm, "site" | "from" | "level">): string[] { const all = (this.answers[a.site] ?? []).filter((p) => p !== a.from), up = all.filter((p) => !this.resting(p)); return a.level === "urgent" || !up.length ? all : up; }
  /** Something seen on a camera. The same one again changes nothing. A thing under a mask was never seen; an unsure sight raises
   *  nothing. Returns the alarms it raised. */
  /** Sights of a kind that has not passed its bar on the test set yet (core/eyes.py may_call): the owner may look at them, they call nobody. */
  tried: CaSight[] = [];
  sight(s: CaSight): string[] {
    if (s.trial) { if (!this.known.has(s.id) && this.c.camera(s.camera) && !this.c.hidden(s.camera, s.at)) { this.known.add(s.id); this.tried.push(s); } return []; }
    const cam = this.c.camera(s.camera); if (!cam || cam.off || this.known.has(s.id) || !cmOk(s.t) || s.t > this.c.now()) return []; this.known.add(s.id); if (s.sure < CCTV_RULES.sure || this.c.hidden(s.camera, s.at)) return [];
    const key = `${s.camera}|${s.track}`, before = this.last.get(key), mode = this.c.mode(cam.site), out: string[] = []; if (before && s.t < before.t) return []; this.last.set(key, s);
    for (const z of this.zones) {
      if (!z.on || z.camera !== s.camera || !z.looks_for.includes(s.kind)) continue; const armed = z.modes.includes(mode) && this.inTime(z, s.t), k = `${z.id}|${s.track}`;
      if (z.kind === "line") { const way = before && s.t - before.t <= 10 ? cvCrossed(z.points[0]!, z.points[1]!, before.at, s.at) : null; if (way) { this.counted.push({ camera: s.camera, zone: z.id, t: s.t, way, kind: s.kind }); if (z.way === way && armed && s.sure >= this.needs(s)) out.push(this.raise("line", cam.site, s.camera, z.id, s.t, false, null, { kind: s.kind, sure: s.sure, by: s.by ?? "", zone: z.id, at: s.at })); } continue; }
      if (!cvInside(z.points, s.at)) { this.since.delete(k); continue; } if (!this.since.has(k)) this.since.set(k, s.t); if (!armed || s.sure < this.needs(s)) continue;
      if (z.kind === "crowd") { const n = [...this.last.values()].filter((l) => l.camera === s.camera && l.kind === "person" && s.t - l.t <= 5 && cvInside(z.points, l.at)).length; if (n <= z.most) this.since.delete(`${z.id}|over`); else if (!this.since.has(`${z.id}|over`)) this.since.set(`${z.id}|over`, s.t); if (n > z.most && s.t - this.since.get(`${z.id}|over`)! >= z.min_s) out.push(this.raise("crowd", cam.site, s.camera, z.id, s.t, false, null, { kind: s.kind, sure: s.sure, by: s.by ?? "", zone: z.id, at: s.at })); }
      else if (s.t - this.since.get(k)! >= z.min_s) out.push(this.raise(z.kind, cam.site, s.camera, z.id, s.t, false, null, { kind: s.kind, sure: s.sure, by: s.by ?? "", zone: z.id, at: s.at }));
    }
    if (s.climbs && s.kind === "person" && this.climbing[s.camera]) this.tried.push(s);
    if (s.lies && s.kind === "person" && this.lying[s.camera]) { if (s.lies_trial) this.tried.push(s); else out.push(this.raise("fall", cam.site, s.camera, null, s.t, false, null, { kind: s.kind, sure: s.sure, by: s.by ?? "", zone: "", at: s.at })); }
    return [...new Set(out)];
  }
  /** Cameras that look for somebody going over a wall or a fence. On trial: seen and shown to the owner, it calls nobody yet. */
  climbing: Record<string, boolean> = {};
  setClimbing(camera: string, on: boolean, by: string): CmRes { if (!this.c.camera(camera)) return cmNo("no_camera"); if (!this.c.may(by, "set_up")) return cmNo("not_allowed"); this.climbing[camera] = on; this.c.note("camera_changed", by, camera); return { ok: true }; }
  /** Cameras that tell when somebody lies still for a while (core/eyes.py Lying), open or closed; the owner or a manager switches it. */
  lying: Record<string, boolean> = {};
  setLying(camera: string, on: boolean, by: string): CmRes { if (!this.c.camera(camera)) return cmNo("no_camera"); if (!this.c.may(by, "set_up")) return cmNo("not_allowed"); this.lying[camera] = on; this.c.note("camera_changed", by, camera); return { ok: true }; }
  // ---- learning this site from wrong alarms, on the site only
  taught: CaTaught[] = [];
  private cell(at: CvPoint): string { const n = CCTV_RULES.own.cell; return `${Math.floor(at[0] / n)}:${Math.floor(at[1] / n)}`; }
  /** How sure a sight must be to call here: more in a spot that was wrong before, for a person never above the register's limit. */
  needs(s: { camera: string; kind: CaSeen; at: CvPoint }): number { const O = CCTV_RULES.own, x = this.taught.find((q) => q.camera === s.camera && q.kind === s.kind && q.cell === this.cell(s.at)); return !x || x.wrong < O.wrong_before ? CCTV_RULES.sure : Math.min(s.kind === "person" ? O.person_most : 101, x.most + O.surer); }
  private teach(a: CaAlarm, what: string): void {
    if (!a.why?.at || !a.camera || what === "test") return; const cell = this.cell(a.why.at), i = this.taught.findIndex((q) => q.camera === a.camera && q.kind === a.why!.kind && q.cell === cell);
    if (what === "real") { if (i >= 0) this.taught.splice(i, 1); return; } if (i < 0) this.taught.push({ camera: a.camera, kind: a.why.kind, cell, wrong: 1, most: a.why.sure }); else { const x = this.taught[i]!; x.wrong += 1; x.most = Math.max(x.most, a.why.sure); }
  }
  forget(camera: string, by: string): CmRes { if (!this.c.may(by, "manage")) return cmNo("not_allowed"); this.taught = this.taught.filter((q) => q.camera !== camera); this.c.note("camera_changed", by, camera); return { ok: true }; }
  /** An alert in the owner's own words, or a place not opened or closed on time (ts/src/camownlive.ts decides when). */
  own(kind: "own" | "not_opened" | "not_closed", site: string, camera: string | null, rule: string, t: number, why: CaWhy | null = null): string { return this.raise(kind, site, camera, rule, t, false, null, why); }
  /** One thing going on is one alarm: more of the same within the quiet time joins it. */
  private raise(kind: CaKind, site: string, camera: string | null, zone: string | null, t: number, quiet = false, who: string | null = null, why: CaWhy | null = null): string {
    const was = this.alarms.find((a) => a.kind === kind && a.site === site && a.camera === camera && a.zone === zone && !a.done && t - a.last <= CCTV_RULES.alarm.quiet_s), R = CCTV_RULES.record; if (was && kind !== "panic" && kind !== "duress") { was.last = Math.max(was.last, t); was.times++; if (was.clip) was.clip = [was.clip[0], was.last + R.post_s]; return was.id; }
    const level = (Object.keys(CCTV_RULES.levels) as CaLevel[]).find((l) => (CCTV_RULES.levels[l] as readonly string[]).includes(kind))!, id = this.c.id("ca"), first = this.answers[site]?.find((p) => p !== who);
    this.alarms.push({ id, site, camera, zone, kind, level, t, last: t, clip: camera ? [Math.max(0, t - R.pre_s), t + R.post_s] : null, times: 1, asked: first ? [{ who: first, t }] : [], seen: null, going: null, done: null, quiet, from: quiet ? who : null, why }); this.c.note("alarm", null, id); return id;
  }
  /** A camera that is covered, moved or gone. While the site is closed or away, or when several go at once, it is an alarm at once. */
  camera(camera: string, state: CmHealth): string | null { const cam = this.c.camera(camera), was = cam?.at.state; if (!cam) return null; this.c.health(camera, state); return state !== was && (state === "covered" || state === "moved" || state === "offline") ? this.raise(state, cam.site, camera, null, this.c.now()) : null; }
  /** Smoke or a fall in the picture, or an outside sensor: Please check. LynkCCTV is never a fire alarm. */
  told(kind: "smoke" | "fall" | "sensor", site: string, camera: string | null, t: number): string { return this.raise(kind, site, camera, null, t); }
  /** The panic button, for anybody who works there. It is never refused, never joined to another, and works with no connection. */
  panic(site: string, by: string, camera: string | null = null): string { return this.raise("panic", site, camera, null, this.c.now(), false, by); }
  /** The duress PIN: everybody else is told, and the device where it was typed shows nothing. */
  duress(site: string, by: string): string { return this.raise("duress", site, null, null, this.c.now(), true, by); }

  /** What this person's screen shows. A silent alarm is never on the screen of the site it came from. */
  list(site: string | null, here = false): CaAlarm[] { const L = Object.keys(CCTV_RULES.levels); return this.alarms.filter((a) => !a.done && (site === null || a.site === site) && !(here && a.quiet)).sort((a, b) => L.indexOf(a.level) - L.indexOf(b.level) || a.t - b.t); }
  /** Seen: somebody looks at it. It is not done by that. */
  see(id: string, by: string): CmRes { const a = this.alarms.find((q) => q.id === id); if (!a || a.done) return cmNo("no_alarm"); if (!this.c.may(by, "operate")) return cmNo("not_allowed"); if (!a.seen) { a.seen = { by, t: this.c.now() }; this.c.note("alarm_seen", by, id); } return { ok: true, id }; }
  send(id: string, guard: string, by: string): CmRes { const a = this.alarms.find((q) => q.id === id); if (!a || a.done) return cmNo("no_alarm"); if (!this.c.may(by, "operate") || !this.c.may(guard, "operate")) return cmNo("not_allowed"); this.see(id, by); a.going = { who: guard, t: this.c.now(), there: null }; this.c.note("alarm_passed", by, id); return { ok: true, id }; }
  there(id: string, by: string): CmRes { const a = this.alarms.find((q) => q.id === id); if (!a?.going || a.going.who !== by) return cmNo("not_yours"); a.going.there ??= this.c.now(); return { ok: true, id }; }
  /** Closed with what it was and a note. An urgent one is closed only after it was seen, and a duress alarm never by who raised it. */
  close(id: string, what: (typeof CCTV_RULES.alarm.outcomes)[number], note: string, by: string): CmRes { const a = this.alarms.find((q) => q.id === id); if (!a || a.done) return cmNo("no_alarm"); if (!this.c.may(by, "operate")) return cmNo("not_allowed"); if (!note.trim()) return cmNo("reason_missing"); if (!a.seen) return cmNo("look_first"); if (a.kind === "duress" && !this.c.may(by, "decide")) return cmNo("needs_manager"); a.done = { by, t: this.c.now(), what, note: note.trim() }; this.teach(a, what); this.c.note("alarm_done", by, id); return { ok: true, id }; }
  /** Nobody looked in time: the next person is asked, and after the last one everybody again from the first. */
  tick(): { alarm: string; who: string }[] {
    const t = this.c.now(), out: { alarm: string; who: string }[] = [];
    for (const a of this.alarms) { const P = this.asks(a), last = a.asked.at(-1); if (a.done || a.seen || !P.length || (last && t - last.t < CCTV_RULES.alarm.answer_s[a.level])) continue; const who = P[(last ? P.indexOf(last.who) + 1 : 0) % P.length]!; a.asked.push({ who, t }); this.c.note("alarm_passed", null, a.id); out.push({ alarm: a.id, who }); }
    return out;
  }
  /** How often a zone was wrong, so it can be drawn better. Shown only from five closed alarms up; tests do not count. */
  wrong(zone: string): number | null { const L = this.alarms.filter((a) => a.zone === zone && a.done && a.done.what !== "test"); return L.length < 5 ? null : Math.floor((L.filter((a) => a.done!.what === "false").length * 10_000) / L.length); }
  /** For an inspector and the owner: which version of the recognition said what, how sure it was, and what a person decided. Tests do not count
   *  in the totals. Null for who may not check. */
  aiRecord(site: string, from: number, until: number, by: string): { totals: { by: string; right: number; wrong: number; open: number }[]; rows: { t: number; camera: string; by: string; kind: CaSeen; sure: number; outcome: string | null; who: string | null }[] } | null {
    if (!this.c.may(by, "check")) return null; const L = this.alarms.filter((a) => a.site === site && a.why?.by && a.t >= from && a.t < until), names = [...new Set(L.map((a) => a.why!.by))].sort(), n = (v: string, f: (a: CaAlarm) => boolean): number => L.filter((a) => a.why!.by === v && f(a)).length;
    return { totals: names.map((v) => ({ by: v, right: n(v, (a) => a.done?.what === "real"), wrong: n(v, (a) => a.done?.what === "false"), open: n(v, (a) => !a.done) })), rows: L.map((a) => ({ t: a.t, camera: a.camera!, by: a.why!.by, kind: a.why!.kind, sure: a.why!.sure, outcome: a.done?.what ?? null, who: a.done?.by ?? null })) };
  }
  /** People and vehicles over a line: counts only. */
  count(zone: string, from: number, until: number, kind: CaSeen = "person"): { in: number; out: number } { const L = this.counted.filter((x) => x.zone === zone && x.kind === kind && x.t >= from && x.t < until); return { in: L.filter((x) => x.way === "in").length, out: L.filter((x) => x.way === "out").length }; }

  /** Everybody out: the walls show the ways out and LynkGate may open every gate (handed in). Ended by a manager. */
  opens: ((site: string) => void) | null = null;
  evacuate(site: string, by: string): CmRes { if (!this.c.site(site)) return cmNo("no_site"); if (!this.c.may(by, "operate")) return cmNo("not_allowed"); if (!this.evacuating[site]) { this.evacuating[site] = { t: this.c.now(), by }; this.c.note("evacuation", by, site); this.opens?.(site); } return { ok: true }; }
  allClear(site: string, by: string): CmRes { if (!this.evacuating[site]) return cmNo("nothing"); if (!this.c.may(by, "decide")) return cmNo("needs_manager"); delete this.evacuating[site]; this.c.note("evacuation_ended", by, site); return { ok: true }; }
}
