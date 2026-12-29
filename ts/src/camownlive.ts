/** Alerts in the owner's own words (LynkCCTV, CCTV UPDATE, master blueprint section 89; improvements 7, 8, 9 and 34; catalog/cctv.v1.json
 *  own): "a van at the back door after 18:00". The words are read by camask.ts with no internet and no AI model; what was understood is
 *  shown; the alert is tried on the days already recorded; only then can it be switched on. It also tells when a place was not opened or
 *  closed on time, and may sound a calm warning tone while the place is closed. */
import { CCTV_RULES } from "./cctv.generated.js";
import { ckEmpty, ckFits, ckRead, type CkQuery } from "./camask.js";
import type { LiveCameraWatch, CwSeen } from "./camwatchlive.js";
import { cmNo, cmOk } from "./camlive.js";
import type { CmRes } from "./camlive.js";

/** min_s: how long it must stay. also: a second thing that must be there too, or must not be, within some seconds. */
export interface CoRule { id: string; site: string; text: string; q: CkQuery; cameras: string[] | null; min_s: number; also: { q: CkQuery; cameras: string[] | null; there: boolean; within_s: number } | null; on: boolean; tried: { t: number; days: number; hits: string[] } | null; by: string }
export interface CoHours { site: string; open_by: number | null; close_by: number | null; told: string }

export class LiveOwnAlerts {
  rules: CoRule[] = [];
  hours: CoHours[] = [];
  /** Cameras that may speak the warning while the place is closed. */
  speak: Record<string, boolean> = {};
  said: { t: number; camera: string; alarm: string }[] = [];
  /** Places where somebody should be: told when a camera saw nobody for so many minutes while the place is open. Never about one named person. */
  nobody: { site: string; camera: string; after_min: number; from: number; told: number }[] = [];
  private waits: { rule: string; seen: string; at: number }[] = [];
  constructor(private w: LiveCameraWatch) { w.heard.push((s) => this.hear(s)); }

  /** A new alert, off. Nothing understood is refused, never guessed. */
  add(x: { site: string; text: string; lang: string; cameras?: string[]; min_s?: number; also?: { text: string; cameras?: string[]; there: boolean; within_s: number } }, by: string): CmRes {
    const C = this.w.a.c; if (!C.site(x.site)) return cmNo("no_site"); if (!C.may(by, "manage")) return cmNo("not_allowed"); if (!C.has("search")) return cmNo("higher_plan"); const q = ckRead(x.text, x.lang), z = x.also ? ckRead(x.also.text, x.lang) : null; if (ckEmpty(q) || !q.any.length || (z && !z.any.length)) return cmNo("not_understood");
    if ([...(x.cameras ?? []), ...(x.also?.cameras ?? [])].some((c) => C.camera(c)?.site !== x.site)) return cmNo("no_camera"); if (!cmOk(x.min_s ?? 0) || (x.also && !cmOk(x.also.within_s))) return cmNo("times");
    const id = C.id("co"); this.rules.push({ id, site: x.site, text: x.text.trim(), q, cameras: x.cameras ?? null, min_s: x.min_s ?? 0, also: x.also && z ? { q: z, cameras: x.also.cameras ?? null, there: x.also.there, within_s: x.also.within_s } : null, on: false, tried: null, by }); return { ok: true, id };
  }
  private fits(r: { q: CkQuery; cameras: string[] | null }, site: string, s: CwSeen, now: number): boolean { const C = this.w.a.c; return C.camera(s.camera)?.site === site && (!r.cameras || r.cameras.includes(s.camera)) && ckFits({ ...r.q, day: null }, s, now, C.offset); }
  private with(r: CoRule, s: CwSeen, now: number): boolean { const a = r.also; if (!a) return true; const any = this.w.seen.some((x) => x.id !== s.id && x.from <= s.to + a.within_s && x.to >= s.from - a.within_s && this.fits(a, r.site, x, now)); return any === a.there; }
  /** How often it would have called on the days already recorded: the moments themselves, to look at. */
  try(id: string, by: string): { hits: CwSeen[]; a_day_x10: number } | null {
    const r = this.rules.find((q) => q.id === id), C = this.w.a.c; if (!r || !C.may(by, "manage")) return null; const now = C.now(), days = CCTV_RULES.own.try_days, hits = this.w.seen.filter((s) => s.from >= now - days * 86_400 && s.to - s.from >= r.min_s && this.fits(r, r.site, s, now) && this.with(r, s, now)).sort((a, b) => b.from - a.from);
    r.tried = { t: now, days, hits: hits.map((s) => s.id) }; C.note("looked", by, `try:${id}`); return { hits, a_day_x10: Math.ceil((hits.length * 10) / days) };
  }
  /** Corrected words are a new alert again: off, and to be tried. */
  change(id: string, text: string, lang: string, by: string): CmRes { const r = this.rules.find((q) => q.id === id); if (!r) return cmNo("not_found"); if (!this.w.a.c.may(by, "manage")) return cmNo("not_allowed"); const q = ckRead(text, lang); if (!q.any.length) return cmNo("not_understood"); r.text = text.trim(); r.q = q; r.on = false; r.tried = null; return { ok: true, id }; }
  /** Only after it was tried. One that would call many times a day must be said yes to knowingly. */
  turn(id: string, on: boolean, by: string, evenMany = false): CmRes { const r = this.rules.find((q) => q.id === id), O = CCTV_RULES.own; if (!r) return cmNo("not_found"); if (!this.w.a.c.may(by, "manage")) return cmNo("not_allowed"); if (on && !r.tried) return cmNo("try_first"); if (on && !evenMany && r.tried!.hits.length > O.many_a_day * r.tried!.days) return cmNo("too_many"); r.on = on; return { ok: true, id }; }
  remove(id: string, by: string): CmRes { if (!this.w.a.c.may(by, "manage")) return cmNo("not_allowed"); this.rules = this.rules.filter((q) => q.id !== id); return { ok: true }; }

  private call(r: CoRule, s: CwSeen): void { this.w.a.own("own", r.site, s.camera, r.id, s.from, { kind: s.kind, sure: 100, by: "", zone: r.id, at: s.at }); }
  private hear(s: CwSeen): void {
    const now = this.w.a.c.now();
    for (const r of this.rules) if (r.on && s.to - s.from >= r.min_s && this.fits(r, r.site, s, now)) { if (r.also && !r.also.there) this.waits.push({ rule: r.id, seen: s.id, at: s.to + r.also.within_s }); else if (this.with(r, s, now)) this.call(r, s); }
    for (const r of this.rules) if (r.on && r.also?.there && this.fits(r.also, r.site, s, now)) { const first = this.w.seen.find((x) => x.id !== s.id && x.to - x.from >= r.min_s && x.from <= s.to + r.also!.within_s && x.to >= s.from - r.also!.within_s && this.fits(r, r.site, x, now)); if (first) this.call(r, first); }
  }

  setNobody(camera: string, after_min: number | null, by: string): CmRes {
    const C = this.w.a.c, cam = C.camera(camera); if (!cam) return cmNo("no_camera"); if (!C.may(by, "manage")) return cmNo("not_allowed"); if (after_min !== null && (!cmOk(after_min) || !after_min || after_min > 1440)) return cmNo("times");
    this.nobody = this.nobody.filter((x) => x.camera !== camera); if (after_min !== null) this.nobody.push({ site: cam.site, camera, after_min, from: C.now(), told: 0 }); C.note("camera_changed", by, camera); return { ok: true, id: camera };
  }
  /** Since when nobody was seen there. */
  empty(camera: string): number { const n = this.nobody.find((x) => x.camera === camera), last = this.w.seen.reduce((m, s) => (s.camera === camera && s.kind === "person" ? Math.max(m, s.to) : m), 0); return Math.max(last, n?.from ?? 0); }
  // ---- not opened or closed on time. Minutes of the day; null: not asked.
  setHours(site: string, open_by: number | null, close_by: number | null, by: string): CmRes { const C = this.w.a.c; if (!C.site(site)) return cmNo("no_site"); if (!C.may(by, "manage")) return cmNo("not_allowed"); if ([open_by, close_by].some((m) => m !== null && (!cmOk(m) || m > 1439))) return cmNo("times"); this.hours = [...this.hours.filter((h) => h.site !== site), { site, open_by, close_by, told: "" }]; return { ok: true }; }
  /** The clock, once a minute or so. */
  tick(): void {
    const C = this.w.a.c, t = C.now(), local = t + C.offset, day = Math.floor(local / 86_400), min = Math.floor((local % 86_400) / 60);
    for (const w of this.waits.filter((x) => x.at <= t)) { const r = this.rules.find((q) => q.id === w.rule), s = this.w.seen.find((x) => x.id === w.seen); if (r?.on && s && this.with(r, s, t)) this.call(r, s); } this.waits = this.waits.filter((x) => x.at > t);
    for (const n of this.nobody) { if (C.mode(n.site) !== "open") { n.from = t; continue; } if (C.camera(n.camera)?.at.state !== "ok") continue; const since = this.empty(n.camera); if (t - since >= n.after_min * 60 && n.told !== since) { n.told = since; this.w.a.own("own", n.site, n.camera, `nobody:${n.camera}`, t); } }
    for (const h of this.hours) for (const [what, by, bad] of [["not_opened", h.open_by, C.mode(h.site) !== "open"], ["not_closed", h.close_by, C.mode(h.site) === "open"]] as const) { const key = `${day}:${what}`; if (by !== null && min >= by && min < by + 60 && bad && !h.told.includes(key)) { h.told = `${h.told.split(",").filter((x) => x.startsWith(`${day}:`)).join(",")},${key}`; this.w.a.own(what, h.site, null, `hours:${what}`, t); } }
  }

  // ---- a calm warning tone (nothing in LynkOmni records a voice: owner, 29 December 2026)
  setSpeak(camera: string, on: boolean, by: string): CmRes { const C = this.w.a.c, cam = C.camera(camera); if (!cam) return cmNo("no_camera"); if (C.role(by) !== "owner") return cmNo("not_allowed"); if (on && !cam.tools.includes("talk")) return cmNo("cannot_speak"); this.speak[camera] = on; C.note("camera_changed", by, camera); return { ok: true }; }
  /** Cameras that sound it now, for alarms that just called: three short tones, no voice. Never while it is open, never beside a silent
   *  alarm, and not again within the minute. */
  warn(): string[] {
    const A = this.w.a, C = A.c, t = C.now(), out: string[] = [];
    for (const a of A.alarms) { if (a.done || !a.camera || !["intrusion", "line", "loiter"].includes(a.kind) || t - a.last > 10 || !this.speak[a.camera] || C.mode(a.site) === "open" || A.alarms.some((q) => q.site === a.site && q.quiet && !q.done) || this.said.some((x) => x.camera === a.camera && t - x.t < CCTV_RULES.own.say_again_s)) continue; this.said.push({ t, camera: a.camera, alarm: a.id }); C.note("tool_on", null, `${a.camera}:warning`); out.push(a.camera); }
    return out;
  }
}
