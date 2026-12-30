/** Doors with a lock that a phone or a code opens, in LynkProperty (section 9B; blueprint 95.8; rules in catalog/property.v1.json doors).
 *  It decides who may open which door at a moment, from the agreements, viewings and repairs the engines hold; the lock itself is a door
 *  handed in (PdLock, LynkDriver's kind door_access), and only its answer says that a door is open. Never here: a lock's secret, a
 *  queue for later, or anything that tells the business when a tenant comes or goes. */
import { PROPERTY } from "./property.generated.js";
import type { LiveAhead } from "./propertyahead.js";
import type { LiveUpkeep } from "./propertycare.js";
import { letDayOk, letDays } from "./propertylive.js";
import type { LetRes, LiveProperty } from "./propertylive.js";

const PDR = PROPERTY.doors;
/** The place's own lock or controller. Null: it cannot be reached now. */
export type PdLock = (lock: string) => "open" | "refused" | null;
export type PdRight = "lives" | "guest" | "viewing" | "repair" | "urgent" | "empty" | "shared";
export interface PdDoor { id: string; place: string; unit: string | null; name: string; lock: string; /** The day its code or key was last changed. */ changed: string }
export interface PdPass { id: string; door: string; by: string; guest: string; from: string; to: string; off: boolean }
export interface PdTry { t: number; door: string; who: string; right: PdRight | null; state: "open" | "failed" | "refused" }
const pdNo = (why: string): LetRes => ({ ok: false, why });

export class LiveDoors {
  doors: PdDoor[] = []; passes: PdPass[] = []; private tries: PdTry[] = []; private n = 0;
  constructor(public h: LiveProperty, public care: LiveUpkeep, public ahead: LiveAhead, private lock: PdLock) {}
  private get now(): number { return this.care.now(); }
  door(id: string): PdDoor | undefined { return this.doors.find((d) => d.id === id); }

  add(by: string, d: { place: string; unit?: string; name: string; lock: string }): LetRes {
    if (!this.h.can(by, PDR.set)) return pdNo("not_allowed"); if (!this.h.place(d.place) || (d.unit && this.h.unit(d.unit)?.place !== d.place)) return pdNo("place"); if (!d.name.trim() || !d.lock.trim()) return pdNo("what");
    if (this.doors.some((x) => x.lock === d.lock.trim())) return pdNo("already"); const id = `dr${++this.n}`; this.doors.push({ id, place: d.place, unit: d.unit ?? null, name: d.name.trim(), lock: d.lock.trim(), changed: this.h.today() }); return { ok: true, id };
  }
  private lives(who: string, d: PdDoor): boolean {
    return this.h.leases.some((l) => { if (!l.tenants.includes(who) || this.h.state(l) !== "running") return false; const u = this.h.unit(l.unit)!; return u.place === d.place && (!d.unit || d.unit === l.unit || u.inside === d.unit); });
  }
  private let_(d: PdDoor): boolean { return !!d.unit && ["let", "partly"].includes(this.h.status(d.unit)); }
  /** Why this person may open this door now, or null. */
  may(who: string, door: string): PdRight | null {
    const d = this.door(door), now = this.now; if (!d) return null;
    if (this.lives(who, d)) return "lives";
    const day = this.h.today(); if (this.passes.some((p) => !p.off && p.guest === who && p.from <= day && day <= p.to && this.lives(p.by, this.door(p.door)!) && (p.door === door || (!d.unit && this.door(p.door)!.place === d.place)))) return "guest";
    const m = PDR.view_before_min * 60; if (this.ahead.views.some((v) => v.person === who && !v.video && now >= v.from - m && now <= v.to && (d.unit ? d.unit === v.unit : this.h.unit(v.unit)!.place === d.place))) return "viewing";
    const jobs = this.care.jobs.filter((j) => j.worker === who && j.state === "given" && j.place === d.place && (!d.unit || j.unit === d.unit));
    if (jobs.some((j) => j.haste === "urgent")) return "urgent"; if (jobs.some((j) => (!!j.visit?.yes && now >= j.visit.from && now <= j.visit.to) || (!d.unit && !j.unit))) return "repair";
    if (!this.h.can(who, PDR.open)) return null; if (!d.unit) return "shared"; if (!this.let_(d)) return "empty";
    return this.care.jobs.some((j) => j.unit === d.unit && j.haste === "urgent" && (j.state === "new" || j.state === "given")) ? "urgent" : null;
  }
  /** Asks the lock. Open only when the lock says so within its seconds; nothing is ever kept to be opened later. */
  open(who: string, door: string): LetRes & { right: PdRight | null } {
    const d = this.door(door); if (!d) return { ...pdNo("place"), right: null }; const right = this.may(who, door), t = this.now, keep = (state: PdTry["state"]): void => { this.tries.push({ t, door, who, right, state }); this.tidy(); };
    if (!right) { keep("refused"); return { ...pdNo("no_right"), right }; }
    const said = this.lock(d.lock), late = this.now - t > PDR.answer_s; if (said !== "open" || late) { keep("failed"); return { ...pdNo(said === null || late ? "lock_away" : "lock_refused"), right }; }
    keep("open"); return { ok: true, right };
  }
  /** A tenant lets a guest in at their own door for some days. */
  guest(by: string, door: string, guest: string, from: string, to: string): LetRes {
    const d = this.door(door); if (!d?.unit || !this.lives(by, d)) return pdNo("not_allowed"); if (!guest.trim() || guest === by) return pdNo("name"); if (!letDayOk(from) || !letDayOk(to) || from < this.h.today() || to < from || letDays(from, to) >= PDR.pass_days) return pdNo("days");
    if (this.guests(by).length >= PDR.passes_most) return pdNo("limit"); const id = `ps${++this.n}`; this.passes.push({ id, door, by, guest: guest.trim(), from, to, off: false }); return { ok: true, id };
  }
  takeBack(by: string, pass: string): LetRes { const p = this.passes.find((x) => x.id === pass && !x.off); if (!p || p.by !== by) return pdNo("nothing_waiting"); p.off = true; return { ok: true }; }
  guests(by: string): PdPass[] { const day = this.h.today(); return this.passes.filter((p) => p.by === by && !p.off && p.to >= day); }
  /** Doors whose code or key still is the one somebody who has left knows. */
  toChange(): { door: string; since: string }[] {
    const day = this.h.today(); return this.doors.flatMap((d) => { if (!d.unit) return []; const last = this.h.leases.filter((l) => l.unit === d.unit && this.h.signedAll(l)).map((l) => this.h.ends(l)).filter((e): e is string => e !== null && e < day).sort().at(-1); return last && d.changed <= last ? [{ door: d.id, since: last }] : []; });
  }
  changed(by: string, door: string): LetRes { const d = this.door(door); if (!this.h.can(by, PDR.open)) return pdNo("not_allowed"); if (!d) return pdNo("place"); d.changed = this.h.today(); return { ok: true }; }
  /** For the tenant of a door: everything at their own door while they live there. */
  mine(who: string): PdTry[] { return this.tries.filter((x) => { const d = this.door(x.door)!; if (!d.unit || !this.lives(who, d)) return x.who === who; const l = this.h.leases.find((y) => y.tenants.includes(who) && this.h.state(y) === "running")!; return new Date((x.t) * 1000).toISOString().slice(0, 10) >= l.from; }); }
  /** For the business: refused tries, locks that did not answer, and what its own people opened. Never a tenant's or a guest's coming and going. */
  seen(by: string): PdTry[] { return this.h.can(by, PDR.open) ? this.tries.filter((x) => x.state === "refused" || (x.right !== "lives" && x.right !== "guest")).map((x) => ({ ...x })) : []; }
  /** Locks that did not answer the last time they were asked, whoever asked: only the lock is named. */
  silent(): string[] { return this.doors.filter((d) => this.tries.filter((x) => x.door === d.id && x.state !== "refused").at(-1)?.state === "failed").map((d) => d.id); }
  private tidy(): void { const from = this.now - PDR.keep_days * 86_400; this.tries = this.tries.filter((x) => x.t >= from); }
}
