/** What a shop learns from its own cameras (master blueprint 89): how many people came in, how many are inside now, where people stand
 *  most, the till's sales beside the video, a whole day in one minute, and the views and the round of a moving camera. Counts only:
 *  nothing here knows or keeps who somebody is, and nothing under a covered part is counted. Whole numbers only. */
import { CCTV_RULES } from "./cctv.generated.js";
import { cmNo, cmOk } from "./camlive.js";
import type { CmRes } from "./camlive.js";
import type { LiveCameraWatch } from "./camwatchlive.js";

export const FG_COLS = 16, FG_ROWS = 9, /** Fewer than this many people in all: no picture of where they stood. */ FG_LEAST = 5, FG_MINUTE = 60, FG_VIEWS = 8, FG_STAY = { least: 10, most: 600 } as const;
export interface FgView { id: string; name: string; at: { pan: number; tilt: number; near: number } }
export interface FgRound { on: boolean; stay_s: number; since: number; by: string }
export interface FgHour { from: number; in: number; out: number }

export class LiveCameraFigures {
  /** The line at each door that counts, and how many may be inside. */
  private doors: Record<string, { limit: number | null; told: number; /** Counting began again here: nobody was inside. */ from: number }> = {};
  views: Record<string, FgView[]> = {}; rounds: Record<string, FgRound> = {};
  /** Where a moving camera looks now, in whole steps; its own maker's numbers stay in the driver. */
  looks: Record<string, { pan: number; tilt: number; near: number }> = {};
  constructor(private w: LiveCameraWatch) {}
  private get c() { return this.w.a.c; }
  private day(t: number): number { return Math.floor((t + this.c.offset) / 86_400) * 86_400 - this.c.offset; }
  /** Lines that count people, one for each door of the place. */
  lines(site: string): { id: string; camera: string }[] { return this.w.a.zones.filter((z) => z.kind === "line" && z.looks_for.includes("person") && this.c.camera(z.camera)?.site === site).map((z) => ({ id: z.id, camera: z.camera })); }
  between(site: string, from: number, until: number): { in: number; out: number } { return this.lines(site).reduce((a, l) => { const n = this.w.a.count(l.id, from, until); return { in: a.in + n.in, out: a.out + n.out }; }, { in: 0, out: 0 }); }
  /** Each hour of the day that has begun; days: each of the last days, today last. */
  hours(site: string, at: number): FgHour[] { const d = this.day(at), now = this.c.now(); return Array.from({ length: 24 }, (_, h) => d + h * 3_600).filter((t) => t <= now).map((from) => ({ from, ...this.between(site, from, from + 3_600) })); }
  days(site: string, n = 7): FgHour[] { const d = this.day(this.c.now()); return Array.from({ length: n }, (_, i) => this.day(d - (n - 1 - i) * 86_400 + 43_200)).map((from) => ({ from, ...this.between(site, from, this.day(from + 129_600)) })); }

  private door(site: string) { return this.doors[site] ??= { limit: null, told: 0, from: 0 }; }
  /** How many are inside now: who came in less who went out, since midnight or since somebody said it was empty. Never below nothing. */
  inside(site: string): number { const n = this.between(site, Math.max(this.day(this.c.now()), this.door(site).from), this.c.now() + 1); return Math.max(0, n.in - n.out); }
  limit(site: string): number | null { return this.door(site).limit; }
  setLimit(site: string, most: number | null, by: string): CmRes { if (!this.c.site(site)) return cmNo("no_site"); if (!this.c.may(by, "manage")) return cmNo("not_allowed"); if (most !== null && (!cmOk(most) || !most || most > 100_000)) return cmNo("not_whole"); const d = this.door(site); d.limit = most; d.told = 0; this.c.note("camera_changed", by, site); return { ok: true, id: site }; }
  /** Somebody looked and nobody is inside: counting starts again from nothing. */
  isEmpty(site: string, by: string): CmRes { if (!this.c.may(by, "operate")) return cmNo("not_allowed"); this.door(site).from = this.c.now(); this.door(site).told = 0; this.c.note("camera_changed", by, site); return { ok: true, id: site }; }
  /** The clock: a full place is told once, and again only after it was below its limit. The round of a moving camera goes on. */
  tick(): void {
    for (const [site, d] of Object.entries(this.doors)) { if (d.limit === null) continue; const n = this.inside(site); if (n < d.limit) d.told = 0; else if (!d.told) { d.told = this.c.now(); this.w.a.own("own", site, this.lines(site)[0]?.camera ?? null, `full:${site}`, this.c.now()); } }
    for (const camera of Object.keys(this.rounds)) this.going(camera);
  }

  /** Where people stood most between two times, 0 to 100 for each part of the picture; null while there are too few to show. */
  heat(camera: string, from: number, until: number): { parts: number[]; people: number } | null {
    const S = this.w.seen.filter((s) => s.camera === camera && s.kind === "person" && s.from < until && s.to >= from && !this.c.hidden(camera, s.at)); if (S.length < FG_LEAST) return null;
    const parts = Array.from({ length: FG_COLS * FG_ROWS }, () => 0), put = (p: readonly [number, number], s: number): void => { const x = Math.min(FG_COLS - 1, Math.floor((p[0] * FG_COLS) / CCTV_RULES.frame)), y = Math.min(FG_ROWS - 1, Math.floor((p[1] * FG_ROWS) / CCTV_RULES.frame)); parts[y * FG_COLS + x]! += s; };
    for (const s of S) { const long = Math.max(2, s.to - s.from), half = Math.floor(long / 2); put(s.at, long - half); put(s.end, half); } const top = Math.max(...parts); return { parts: parts.map((n) => Math.round((n * 100) / top)), people: S.length };
  }

  /** The till's own list beside its camera, newest first, with what to look at. A return with nobody in the picture is Please check. */
  sales(camera: string, from: number, until: number): { id: string; t: number; kind: string; ref: string; look: "" | "nobody_there" | "no_picture" }[] { const odd = new Map(this.w.odd(from, until).map((o) => [o.sale, o.why])); return this.w.sales.filter((s) => s.camera === camera && s.t >= from && s.t < until).sort((a, b) => b.t - a.t || (a.id < b.id ? -1 : 1)).map((s) => ({ id: s.id, t: s.t, kind: s.kind, ref: s.ref, look: odd.get(s.id) ?? "" })); }
  /** Where the member of staff stands at a till: without it nobody can say whether somebody was there. */
  setTill(camera: string, area: readonly (readonly [number, number])[] | null, by: string): CmRes { if (!this.c.camera(camera)) return cmNo("no_camera"); if (!this.c.may(by, "set_up")) return cmNo("not_allowed"); if (area) this.w.tills[camera] = area.map((p) => [p[0], p[1]] as const); else delete this.w.tills[camera]; this.c.note("camera_changed", by, camera); return { ok: true, id: camera }; }

  /** A whole day in one minute: which moment to show at each of its sixty seconds. Moments when something was seen get the time, and
   *  quiet hours are passed over; a day with nothing seen is shown evenly. Only what was recorded. */
  minute(camera: string, at: number): number[] {
    const from = this.day(at), until = Math.min(from + 86_400, this.c.now()), has = this.c.pieces.filter((p) => p.camera === camera && !p.gone && p.start < until && p.end > from).map((p) => [Math.max(p.start, from), Math.min(p.end, until)] as const).sort((a, b) => a[0] - b[0]); if (!has.length) return [];
    const spread = (L: readonly (readonly [number, number])[], n: number): number[] => { const all = L.reduce((a, [x, y]) => a + (y - x), 0); return !all ? [] : Array.from({ length: n }, (_, i) => { let left = Math.floor((all * (2 * i + 1)) / (2 * n)); for (const [x, y] of L) { if (left < y - x) return x + left; left -= y - x; } return L.at(-1)![1] - 1; }); };
    const S: [number, number][] = []; for (const s of this.w.seen.filter((x) => x.camera === camera && x.from < until && x.to > from && has.some(([a, b]) => x.from >= a && x.from < b)).sort((a, b) => a.from - b.from)) { const l = S.at(-1), b = Math.min(until, s.to + 1); if (l && s.from <= l[1]) l[1] = Math.max(l[1], b); else S.push([s.from, b]); }
    const busy = S.length ? Math.min(48, S.length * 4) : 0; return [...new Set([...spread(S, busy), ...spread(has, FG_MINUTE - busy)])].sort((a, b) => a - b);
  }

  // ---- a moving camera: views kept by name, and a round it makes by itself while nobody needs it
  where(camera: string): { pan: number; tilt: number; near: number } { return this.looks[camera] ??= { pan: 0, tilt: 0, near: 0 }; }
  moved(camera: string, dir: string): void { const p = this.where(camera), step = (n: number, d: number): number => Math.max(-9, Math.min(9, n + d)); if (dir === "left" || dir === "right") p.pan = step(p.pan, dir === "left" ? -1 : 1); if (dir === "up" || dir === "down") p.tilt = step(p.tilt, dir === "up" ? 1 : -1); if (dir === "near" || dir === "far") p.near = Math.max(0, step(p.near, dir === "near" ? 1 : -1)); const r = this.rounds[camera]; if (r) r.since = this.c.now(); }
  keepView(camera: string, name: string, by: string): CmRes { const L = this.views[camera] ??= [], n = name.replace(/\s+/g, " ").trim(); if (!this.c.camera(camera)?.ptz) return cmNo("cannot_move"); if (!this.c.may(by, "operate") || !this.c.can(by, camera, "live")) return cmNo("not_allowed"); if (!n) return cmNo("name_missing"); if (L.length >= FG_VIEWS) return cmNo("full"); const id = this.c.id("vw"); L.push({ id, name: n.slice(0, 40), at: { ...this.where(camera) } }); return { ok: true, id }; }
  dropView(camera: string, id: string, by: string): CmRes { if (!this.c.may(by, "manage")) return cmNo("not_allowed"); this.views[camera] = (this.views[camera] ?? []).filter((v) => v.id !== id); if (this.views[camera]!.length < 2) delete this.rounds[camera]; return { ok: true, id }; }
  /** Turns the camera to a kept view, by the same order as moving it by hand. */
  show(camera: string, id: string, by: string): CmRes & { who?: string } { const v = this.views[camera]?.find((x) => x.id === id); if (!v) return cmNo("not_found"); const r = this.w.move(camera, by); if (r.ok) { this.looks[camera] = { ...v.at }; if (this.rounds[camera] && by !== "tour") this.rounds[camera]!.since = this.c.now(); } return r; }
  setRound(camera: string, on: boolean, stay_s: number, by: string): CmRes { if (!this.c.may(by, "manage")) return cmNo("not_allowed"); if (!on) { delete this.rounds[camera]; return { ok: true, id: camera }; } if ((this.views[camera]?.length ?? 0) < 2) return cmNo("two_views"); if (!cmOk(stay_s) || stay_s < FG_STAY.least || stay_s > FG_STAY.most) return cmNo("times"); this.rounds[camera] = { on: true, stay_s, since: this.c.now(), by }; this.c.note("camera_changed", by, camera); return { ok: true, id: camera }; }
  /** The view the round is at now; "" while an open alarm of this camera or a person holds it. It goes on by itself afterwards. */
  going(camera: string): string { const r = this.rounds[camera], L = this.views[camera] ?? [], site = this.c.camera(camera)?.site; if (!r || L.length < 2 || !site) return ""; if (this.w.a.list(site).some((a) => a.camera === camera)) return ""; const m = this.w.moving[camera]; if (m && m.who !== "tour" && this.c.now() - m.t < CCTV_RULES.ptz.hold_s) return ""; const v = L[Math.floor(Math.max(0, this.c.now() - r.since) / r.stay_s) % L.length]!; this.looks[camera] = { ...v.at }; return v.id; }
}
