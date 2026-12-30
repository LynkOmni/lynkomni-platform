/** Looking after a thing LynkGuard protects (section 7B; catalog/protection.v1.json visit): the maker's recalls, asking a garage for a
 *  time, and places nearby. On ts/src/guardlive.ts and the location core. The garage and the map are doors handed in; only the garage's
 *  own answer, written by the cloud, makes a visit certain. */
import { GUARDING } from "./guarding.generated.js";
import type { GdRes, LiveGuard } from "./guardlive.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";

const GVS = GUARDING.visit, gvsNo = (why: string): GdRes => ({ ok: false, why });
const gvsDay = (d: string): number => { const t = Date.parse(`${d}T00:00:00Z`); return /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d ? t / 1000 : NaN; };
export type GvNear = (typeof GVS.kinds_near)[number];
export interface GvRecall { ref: string; what: string; source: string; unit: string; day: string; fixed: { day: string; garage: string } | null; /** Known from LynkMotion, where it is put right. */ outside: boolean }
export interface GvVisit { id: string; unit: string; garage: string; what: string; day: string; min: number; state: "asked" | "other" | "confirmed" | "refused" | "off"; by: string }
export interface GvPlace { name: string; at: LocPlace }

export class LiveGuardVisit {
  private own: GvRecall[] = []; visits: GvVisit[] = []; private n = 0;
  /** near: LynkMap's places of a kind around a point. motion: the recalls LynkMotion already knows, when the business uses it. */
  constructor(readonly G: LiveGuard, private near: (kind: GvNear, at: LocPlace) => readonly GvPlace[] = () => [], private motion: () => readonly Omit<GvRecall, "outside">[] = () => [], private offset_s: () => number = () => 0) {}
  private may(who: string): boolean { return (GUARDING.plus.set as readonly string[]).includes(this.G.people.find((p) => p.id === who)?.role ?? ""); }
  today(): string { return new Date((this.G.now() + this.offset_s()) * 1000).toISOString().slice(0, 10); }

  // ---- the makers' recalls ----
  recalls(): GvRecall[] { return [...this.motion().map((r) => ({ ...r, outside: true })), ...this.own].filter((r, i, l) => l.findIndex((x) => x.ref.toLowerCase() === r.ref.toLowerCase() && x.unit === r.unit) === i).sort((a, b) => Number(!!a.fixed) - Number(!!b.fixed) || (a.day < b.day ? 1 : -1)); }
  addRecall(by: string, d: { ref: string; what: string; source: string; units: readonly string[] }): GdRes {
    if (!this.may(by)) return gvsNo("not_allowed"); const ref = d.ref.trim(), what = d.what.trim(), source = d.source.trim(); if (!ref || !what) return gvsNo("recall"); if (!source) return gvsNo("source"); if (!d.units.length || d.units.some((u) => !this.G.item(u))) return gvsNo("no_unit"); const have = this.recalls(), units = d.units.filter((u) => !have.some((r) => r.unit === u && r.ref.toLowerCase() === ref.toLowerCase()));
    if (!units.length) return gvsNo("recall_there"); if (this.own.length + units.length > GVS.recalls_most) return gvsNo("too_many"); for (const unit of units) this.own.push({ ref, what, source, unit, day: this.today(), fixed: null, outside: false }); return { ok: true };
  }
  fixRecall(by: string, ref: string, unit: string, garage: string, day: string): GdRes { if (!this.may(by)) return gvsNo("not_allowed"); const r = this.own.find((x) => x.ref === ref && x.unit === unit); if (!r || r.fixed) return gvsNo("state"); if (!garage.trim()) return gvsNo("garage"); if (Number.isNaN(gvsDay(day)) || day > this.today()) return gvsNo("visit_day"); r.fixed = { day, garage: garage.trim() }; return { ok: true }; }

  // ---- a time at the garage ----
  ask(by: string, d: { unit: string; garage: string; what: string; day: string; min: number }): GdRes {
    if (!this.may(by)) return gvsNo("not_allowed"); if (!this.G.item(d.unit)) return gvsNo("no_unit"); if (!d.garage.trim()) return gvsNo("garage"); if (!d.what.trim()) return gvsNo("visit_what"); const at = gvsDay(d.day), today = gvsDay(this.today()); if (Number.isNaN(at) || at < today || at > today + GVS.ahead_days * 86_400 || !Number.isInteger(d.min) || d.min < GVS.day_minutes[0]! || d.min > GVS.day_minutes[1]! || at + d.min * 60 - this.offset_s() <= this.G.now()) return gvsNo("visit_day");
    if (this.visits.some((v) => v.unit === d.unit && v.day === d.day && ["asked", "other", "confirmed"].includes(v.state))) return gvsNo("visit_twice"); if (this.visits.length >= GVS.visits_most) return gvsNo("too_many"); const id = `g${++this.n}`; this.visits.push({ id, unit: d.unit, garage: d.garage.trim(), what: d.what.trim(), day: d.day, min: d.min, state: "asked", by }); return { ok: true, id };
  }
  /** The garage's own answer, written by the cloud alone: yes, no, or another time. The same answer twice changes nothing. */
  answer(id: string, a: { ok: true } | { ok: false } | { day: string; min: number }): GdRes { const v = this.visits.find((x) => x.id === id); if (!v || v.state !== "asked") return gvsNo("state"); if ("day" in a) { if (Number.isNaN(gvsDay(a.day)) || !Number.isInteger(a.min)) return gvsNo("visit_day"); v.day = a.day; v.min = a.min; v.state = "other"; } else v.state = a.ok ? "confirmed" : "refused"; return { ok: true }; }
  /** The owner says yes to the garage's other time. */
  agree(by: string, id: string): GdRes { const v = this.visits.find((x) => x.id === id); if (!this.may(by)) return gvsNo("not_allowed"); if (!v || v.state !== "other") return gvsNo("state"); v.state = "confirmed"; return { ok: true }; }
  callOff(by: string, id: string): GdRes { const v = this.visits.find((x) => x.id === id); if (!this.may(by)) return gvsNo("not_allowed"); if (!v || !["asked", "other", "confirmed"].includes(v.state)) return gvsNo("state"); v.state = "off"; return { ok: true }; }

  // ---- places nearby ----
  /** The nearest first, by the straight line; the way by road is longer. */
  around(who: string, kind: GvNear, at: LocPlace): { name: string; at: LocPlace; m: number }[] | null { return this.may(who) ? this.near(kind, at).map((p) => ({ ...p, m: locDistanceM(at, p.at) })).filter((p) => p.m <= GVS.near_m).sort((a, b) => a.m - b.m || (a.name < b.name ? -1 : 1)).slice(0, GVS.near_most) : null; }
}
