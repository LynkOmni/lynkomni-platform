/** More of what an owner sets for the things they protect (section 7B; catalog/protection.v1.json plus): areas with their own names, their
 *  own speed limit, the vehicle's battery, what the police need to know it by, who is called first, and its papers in one place. On
 *  ts/src/guardlive.ts and the location core. Whole numbers only; positions are only handed in, never kept here. */
import { GUARDING } from "./guarding.generated.js";
import type { GdRes, LiveGuard } from "./guardlive.js";
import { locZoneMoves, locZoneProblems } from "./location.js";
import type { LocKept, LocZone } from "./location.js";
import { dwkType } from "./paperkind.js";

const GXP = GUARDING.plus, gxNo = (why: string): GdRes => ({ ok: false, why }), gxIn = (n: unknown, r: readonly number[]): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= r[0]! && n <= r[1]!;
export type GxTell = (typeof GXP.tell)[number];
export type GxPaper = (typeof GXP.paper_kinds)[number];
export type GxFor = keyof typeof GXP.packs;
export interface GxArea { id: string; name: string; zone: LocZone; units: string[]; tell: GxTell[]; made: number; by: string }
export interface GxNews { unit: string; what: GxTell | "too_fast" | "battery_low"; area: string | null; value: number; t: number }
export interface GxSpeed { mms: number; drivers: string[]; read: string[]; from: number | null; by: string }
export interface GxFile { id: string; unit: string; kind: GxPaper; name: string; type: string; bytes: number; sha: string; t: number; by: string }
export interface GxMarks { plate: string; colour: string; chassis: string }
export interface GxCaller { name: string; contact: string }

export class LiveGuardPlus {
  areas: GxArea[] = []; news: GxNews[] = []; speeds: Record<string, GxSpeed> = {}; low: Record<string, number> = {}; volts: { unit: string; mv: number; t: number }[] = []; files: GxFile[] = []; callers: Record<string, GxCaller[]> = {}; private marks: Record<string, GxMarks> = {}; private n = 0;
  constructor(readonly G: LiveGuard) {}
  private may(who: string): boolean { return (GXP.set as readonly string[]).includes(this.G.people.find((p) => p.id === who)?.role ?? ""); }
  private tellOnce(x: GxNews): GxNews | null { if (this.news.some((n) => n.unit === x.unit && n.what === x.what && n.area === x.area && n.t === x.t)) return null; this.news.push(x); return x; }

  // ---- areas with their own names ----
  addArea(by: string, d: { name: string; zone: LocZone; units: readonly string[]; tell: readonly GxTell[] }): GdRes { if (!this.may(by)) return gxNo("not_allowed"); const name = d.name.trim(); if (!name) return gxNo("name_missing"); if (this.areas.some((a) => a.name.toLowerCase() === name.toLowerCase())) return gxNo("name_taken"); if (this.areas.length >= GXP.areas_most) return gxNo("too_many"); if (locZoneProblems(d.zone).length) return gxNo("zone"); if (!d.units.length || d.units.some((u) => !this.G.item(u))) return gxNo("no_unit"); if (!d.tell.length) return gxNo("tell"); const id = `a${++this.n}`; this.areas.push({ id, name, zone: structuredClone(d.zone), units: [...new Set(d.units)], tell: [...new Set(d.tell)], made: this.G.now(), by }); return { ok: true, id }; }
  dropArea(by: string, id: string): GdRes { if (!this.may(by)) return gxNo("not_allowed"); const n = this.areas.length; this.areas = this.areas.filter((a) => a.id !== id); return n === this.areas.length ? gxNo("no_area") : { ok: true }; }
  /** What these positions say about the areas of one thing and its speed. Nothing from before the area or the limit was made. */
  watch(unit: string, kept: readonly LocKept[]): GxNews[] {
    const out: (GxNews | null)[] = []; for (const a of this.areas) if (a.units.includes(unit)) for (const m of locZoneMoves(kept, a.zone)) { const what: GxTell | null = m.what === "entered" ? "arrives" : m.what === "left" ? "leaves" : null; if (what && a.tell.includes(what) && m.t >= a.made) out.push(this.tellOnce({ unit, what, area: a.id, value: 0, t: m.t })); }
    const s = this.speeds[unit]; if (s && s.from !== null) { const ok = kept.filter((x) => x.state === "ok" && x.t >= s.from!); let run: LocKept[] = []; const end = (): void => { if (run.length > 1) out.push(this.tellOnce({ unit, what: "too_fast", area: null, value: Math.max(...run.map((x) => x.speed_mms ?? 0)), t: run[0]!.t })); run = []; }; for (const x of ok) if ((x.speed_mms ?? 0) > s.mms) run.push(x); else end(); end(); }
    return out.filter((x): x is GxNews => x !== null);
  }

  // ---- the owner's own speed limit ----
  /** Counts only when every driver named has read it; the owner alone may be the only driver. */
  setSpeed(by: string, unit: string, mms: number, drivers: readonly string[]): GdRes { if (!this.may(by)) return gxNo("not_allowed"); if (!this.G.item(unit)) return gxNo("no_unit"); if (!gxIn(mms, GXP.speed_mms)) return gxNo("speed"); const d = [...new Set(drivers.map((x) => x.trim()).filter(Boolean))]; if (!d.length) return gxNo("no_driver"); const read = d.includes(by) ? [by] : []; this.speeds[unit] = { mms, drivers: d, read, from: read.length === d.length ? this.G.now() : null, by }; return { ok: true }; }
  readSpeed(who: string, unit: string): GdRes { const s = this.speeds[unit]; if (!s || !s.drivers.includes(who)) return gxNo("not_yours"); if (!s.read.includes(who)) s.read.push(who); if (s.from === null && s.read.length === s.drivers.length) s.from = this.G.now(); return { ok: true }; }
  noSpeed(by: string, unit: string): GdRes { if (!this.may(by)) return gxNo("not_allowed"); if (!this.speeds[unit]) return gxNo("state"); delete this.speeds[unit]; return { ok: true }; }

  // ---- the vehicle's own battery ----
  setBattery(by: string, unit: string, mv: number): GdRes { if (!this.may(by)) return gxNo("not_allowed"); if (!this.G.item(unit)) return gxNo("no_unit"); if (!gxIn(mv, GXP.battery_mv)) return gxNo("volts"); this.low[unit] = mv; return { ok: true }; }
  battery(unit: string, mv: number, t = this.G.now()): GxNews | null { if (!this.G.item(unit) || !gxIn(mv, [0, GXP.battery_mv[1]!])) return null; const b = this.volts.filter((v) => v.unit === unit).at(-1); if (b && t <= b.t) return null; this.volts.push({ unit, mv, t }); const min = this.low[unit]; if (min === undefined || mv >= min || !b || b.mv >= min || t - b.t > GXP.battery_twice_s) return null; const well = this.volts.filter((v) => v.unit === unit && v.mv >= min).at(-1)?.t ?? 0; if (this.news.some((n) => n.unit === unit && n.what === "battery_low" && n.t > well)) return null; return this.tellOnce({ unit, what: "battery_low", area: null, value: mv, t }); }

  // ---- what the police know it by, and who is called first ----
  setMarks(by: string, unit: string, m: GxMarks): GdRes { if (!this.may(by)) return gxNo("not_allowed"); if (!this.G.item(unit)) return gxNo("no_unit"); const x = { plate: m.plate.trim().toUpperCase(), colour: m.colour.trim(), chassis: m.chassis.replace(/[\s-]/g, "").toUpperCase() }; if (!x.plate && !x.colour && !x.chassis) return gxNo("marks"); if (x.chassis && !/^[A-Z0-9]{5,25}$/.test(x.chassis)) return gxNo("chassis"); this.marks[unit] = x; return { ok: true }; }
  marksFor(who: string, unit: string): GxMarks | null { return this.may(who) ? this.marks[unit] ?? null : null; }
  /** What an open recovery link shows besides the place: nothing unless the thing is marked as stolen now. */
  police(unit: string): (GxMarks & { photo: string | null }) | null { const m = this.marks[unit]; return this.G.item(unit)?.theft && m ? { ...m, photo: this.files.filter((f) => f.unit === unit && f.kind === "photo").at(-1)?.id ?? null } : null; }
  setCallers(by: string, unit: string, l: readonly GxCaller[]): GdRes { if (!this.may(by)) return gxNo("not_allowed"); if (!this.G.item(unit)) return gxNo("no_unit"); const x = l.map((c) => ({ name: c.name.trim(), contact: c.contact.trim() })).filter((c) => c.name); if (x.length > GXP.callers_most) return gxNo("too_many"); if (x.some((c) => /\S+@\S+\.\S+|\d{7}/.test(`${c.name} ${c.contact}`))) return gxNo("contact"); if (new Set(x.map((c) => c.name.toLowerCase())).size !== x.length) return gxNo("name_taken"); this.callers[unit] = x; return { ok: true }; }

  // ---- its papers in one place ----
  file(by: string, unit: string, x: { kind: GxPaper; name: string; data: Uint8Array; sha: string }): GdRes { if (!this.may(by)) return gxNo("not_allowed"); if (!this.G.item(unit)) return gxNo("no_unit"); if (!(GXP.paper_kinds as readonly string[]).includes(x.kind)) return gxNo("kind"); const type = dwkType(x.data); if (!type || (x.kind === "photo" && type === "application/pdf")) return gxNo("type"); if (x.data.length > 10_000_000) return gxNo("too_big"); const mine = this.files.filter((f) => f.unit === unit); if (mine.some((f) => f.sha === x.sha)) return gxNo("already_there"); if (mine.length >= GXP.papers_most) return gxNo("too_many"); const id = `f${++this.n}`; this.files.push({ id, unit, kind: x.kind, name: x.name.trim(), type, bytes: x.data.length, sha: x.sha, t: this.G.now(), by }); return { ok: true, id }; }
  unfile(by: string, id: string): GdRes { if (!this.may(by)) return gxNo("not_allowed"); const n = this.files.length; this.files = this.files.filter((f) => f.id !== id); return n === this.files.length ? gxNo("state") : { ok: true }; }
  /** What an insurer or a buyer would get, and what is still missing for it. The owner sees it first and sends it. */
  pack(who: string, unit: string, to: GxFor): { files: GxFile[]; missing: GxPaper[] } | null { if (!this.may(who)) return null; const kinds = GXP.packs[to] as readonly GxPaper[], files = this.files.filter((f) => f.unit === unit && kinds.includes(f.kind)); return { files, missing: kinds.filter((k) => !files.some((f) => f.kind === k)) }; }
}
