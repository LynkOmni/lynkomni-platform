/** LynkGuard's lending, second tracker, anything owned, vehicle health and evidence pack (section 7B; rules in
 *  catalog/protection.v1.json things, loans, backup and evidence), on LiveGuard. It works alone: vehicle health is read from
 *  LynkMotion only through a function handed in, and nothing is entered twice. */
import { GUARDING } from "./guarding.generated.js";
import type { GdAlarm, GdItem, GdRes, LiveGuard } from "./guardlive.js";
import { locSilence, locZoneMoves, locZoneProblems } from "./location.js";
import type { LocKept, LocPlace, LocZone } from "./location.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const CARE_LOAN = GUARDING.loans, CARE_PAIR = GUARDING.backup, CARE_PACK = GUARDING.evidence;
export type GcThing = keyof typeof GUARDING.things.types;
export interface GcLimits { hours: { from_min: number; to_min: number; offset_min: number } | null; zone: LocZone | null; max_mms: number | null }
export interface GcNote { t: number; by: string; odo_km: number; note: string; agreed: string | null }
export type GcBreachKind = "outside_hours" | "left_zone" | "too_fast" | "late_back";
export interface GcBreach { loan: string; what: GcBreachKind; t: number }
export interface GcLoan { id: string; unit: string; kind: (typeof CARE_LOAN.kinds)[number]; driver: string; from: number; until: number; by: string; limits: GcLimits; agreed: number | null; out: GcNote | null; back: GcNote | null; ended: { t: number; by: string; reason: string } | null; breaches: GcBreach[] }
export interface GcTracker { unit: string; main: string; backup: string; every_s: number; hint: string; by: string; main_t: number; backup_t: number; battery: number | null; said: string[] }
export interface GcHealth { service: string; unsafe: boolean }
/** What the driver is shown before agreeing, and may look at again at any time. */
export interface GcTold { unit: string; from: number; until: number; trackers: number; limits: GcLimits }

const gdCareNo = (why: string): GdRes => ({ ok: false, why });
const careOdo = (n: number): boolean => Number.isSafeInteger(n) && n >= 0;

export class LiveGuardCare {
  loans: GcLoan[] = [];
  trackers: GcTracker[] = [];
  private n = 0;
  /** `tell`: the driver is always told of a passed limit before the owner's side is. */
  constructor(public guard: LiveGuard, public tell: (to: "driver" | "owner", b: GcBreach, loan: GcLoan) => void = () => undefined, public health: (unit: string) => GcHealth | null = () => null) {}

  private may(who: string, roles: readonly string[]): boolean { const r = this.guard.people.find((p) => p.id === who)?.role; return !!r && roles.includes(r); }
  loan(id: string): GcLoan | undefined { return this.loans.find((l) => l.id === id); }

  // ---- anything you own
  protectThing(x: { unit: string; type: GcThing; by: string; moved_m?: number; zone?: LocZone; hours?: GdItem["hours"]; trusted?: readonly string[] }): GdRes {
    const T = Object.hasOwn(GUARDING.things.types, x.type) ? GUARDING.things.types[x.type] : null;
    if (!T) return gdCareNo("not_a_thing");
    if (x.zone && locZoneProblems(x.zone).length) return gdCareNo("zone");
    if (T.moved_m === null && !x.zone) return gdCareNo("needs_zone");
    const m = x.moved_m ?? T.moved_m;
    return this.guard.protect({ unit: x.unit, kind: T.kind, by: x.by, ...(m === null ? {} : { moved_m: m }), ...(x.zone ? { zone: x.zone } : {}), ...(x.hours ? { hours: x.hours } : {}), ...(x.trusted ? { trusted: x.trusted } : {}) });
  }
  /** A spot is watched for everything except an animal, which walks about inside its zone. */
  watchSpot(unit: string, place: LocPlace, by: string): GdRes {
    if (this.guard.item(unit)?.kind === "animal") return gdCareNo("needs_zone");
    if (this.live(unit)) return gdCareNo("lent_now");
    return this.guard.arm(unit, place, by);
  }

  // ---- lending: rentals, shared vehicles, work
  /** The loan that is out right now. */
  live(unit: string): GcLoan | undefined { return this.loans.find((l) => l.unit === unit && l.out && !l.back && !l.ended); }

  lend(x: { unit: string; kind: GcLoan["kind"]; driver: string; adult: boolean; from: number; until: number; by: string; limits?: Partial<GcLimits> }): GdRes {
    const L: GcLimits = { hours: null, zone: null, max_mms: null, ...x.limits }, day = (n: number): boolean => Number.isSafeInteger(n) && n >= 0 && n <= 1440;
    if (!this.guard.item(x.unit)) return gdCareNo("not_protected");
    if (!this.may(x.by, CARE_LOAN.lend)) return gdCareNo("not_allowed");
    if (!(CARE_LOAN.kinds as readonly string[]).includes(x.kind)) return gdCareNo("kind");
    if (!x.driver.trim() || !x.adult) return gdCareNo("adult_only");
    if (![x.from, x.until].every(Number.isSafeInteger) || x.until <= x.from || x.until <= this.guard.now() || x.until - x.from > CARE_LOAN.days_max * 86_400) return gdCareNo("time");
    if (L.hours && !(day(L.hours.from_min) && day(L.hours.to_min) && L.hours.from_min !== L.hours.to_min)) return gdCareNo("hours");
    if (L.zone && locZoneProblems(L.zone).length) return gdCareNo("zone");
    if (L.max_mms !== null && (!Number.isSafeInteger(L.max_mms) || L.max_mms <= 0)) return gdCareNo("speed");
    if (this.loans.some((l) => l.unit === x.unit && !l.back && !l.ended && (l.out ? true : l.from < x.until && x.from < l.until) && !(l.out && l.until <= x.from))) return gdCareNo("lent_then");
    const id = `n${++this.n}`;
    this.loans.push({ id, unit: x.unit, kind: x.kind, driver: x.driver, from: x.from, until: x.until, by: x.by, limits: L, agreed: null, out: null, back: null, ended: null, breaches: [] });
    return { ok: true, id };
  }

  /** What the driver sees: only their own loan, that there are trackers and how many, and the limits. Never where a tracker is. */
  told(id: string, who: string): GcTold | null {
    const l = this.loan(id);
    if (!l || l.driver !== who || l.back || l.ended) return null;
    return { unit: l.unit, from: l.from, until: l.until, trackers: this.trackers.some((t) => t.unit === l.unit) ? 2 : 1, limits: l.limits };
  }
  agree(id: string, who: string): GdRes {
    const l = this.loan(id);
    if (!l || l.driver !== who || l.ended || l.back) return gdCareNo("no_loan");
    if (!this.guard.item(l.unit)) return gdCareNo("not_protected");
    l.agreed ??= this.guard.now();
    return { ok: true };
  }

  /** Taking it: written down by one side, agreed by the other. The watch on its spot rests from here. */
  take(id: string, by: string, odo_km: number, note = ""): GdRes {
    const l = this.loan(id), t = this.guard.now();
    if (!l || l.ended || l.out) return gdCareNo("no_loan");
    if (by !== l.driver && !this.may(by, CARE_LOAN.lend)) return gdCareNo("not_allowed");
    if (l.agreed === null) return gdCareNo("not_agreed");
    if (t < l.from) return gdCareNo("too_early");
    if (t >= l.until) return gdCareNo("too_late");
    if (this.live(l.unit)) return gdCareNo("still_out");
    if (this.health(l.unit)?.unsafe) return gdCareNo("unsafe");
    if (!careOdo(odo_km)) return gdCareNo("odometer");
    l.out = { t, by, odo_km, note: note.trim(), agreed: null };
    const i = this.guard.item(l.unit);
    if (i) i.armed = null;
    return { ok: true };
  }
  /** Giving it back. `place`: where it stands now, to watch that spot again at once. */
  giveBack(id: string, by: string, odo_km: number, note = "", place: LocPlace | null = null): GdRes & { km?: number } {
    const l = this.loan(id);
    if (!l?.out || l.back || l.ended) return gdCareNo("not_out");
    if (by !== l.driver && !this.may(by, CARE_LOAN.lend)) return gdCareNo("not_allowed");
    if (!careOdo(odo_km) || odo_km < l.out.odo_km) return gdCareNo("odometer");
    l.back = { t: this.guard.now(), by, odo_km, note: note.trim(), agreed: null };
    const i = this.guard.item(l.unit);
    if (i && place && i.kind !== "animal") i.armed = { t: this.guard.now(), place, by: l.by };
    return { ok: true, km: odo_km - l.out.odo_km };
  }
  /** The other side agrees with what was written when it was taken or given back. */
  confirm(id: string, which: "out" | "back", by: string): GdRes {
    const l = this.loan(id), x = l?.[which];
    if (!l || !x) return gdCareNo("nothing_written");
    if (x.by === l.driver ? !this.may(by, CARE_LOAN.lend) || by === l.driver : by !== l.driver) return gdCareNo("other_side");
    x.agreed ??= by;
    return { ok: true };
  }
  /** Ended before it was taken, or when the vehicle came back without a note; always with a reason. */
  endLoan(id: string, by: string, reason: string): GdRes {
    const l = this.loan(id);
    if (!l || l.ended || l.back) return gdCareNo("no_loan");
    if (!this.may(by, CARE_LOAN.end)) return gdCareNo("not_allowed");
    if (!reason.trim()) return gdCareNo("reason_missing");
    l.ended = { t: this.guard.now(), by, reason: reason.trim() };
    return { ok: true };
  }

  private breach(l: GcLoan, what: GcBreachKind, t: number, once: string): GcBreach | null {
    if (l.breaches.some((b) => b.what === what && careKey(b, l) === once)) return null;
    const b: GcBreach = { loan: l.id, what, t };
    l.breaches.push(b);
    this.tell("driver", b, l); this.tell("owner", b, l);
    return b;
  }

  /** Reads the positions of a vehicle that is lent, only those of the loan itself. Hours once a night, speed once an hour. */
  watchLoan(unit: string, kept: readonly LocKept[]): GcBreach[] {
    const l = this.live(unit), out: (GcBreach | null)[] = [];
    if (!l) return [];
    const mine = kept.filter((k) => k.t >= l.out!.t && k.state === "ok"), H = l.limits.hours;
    let fast = 0;
    for (const k of mine) {
      const v = k.speed_mms ?? 0;
      if (H && v > 0) {
        const m = ((Math.floor(k.t / 60) + H.offset_min) % 1440 + 1440) % 1440, inside = H.from_min < H.to_min ? m >= H.from_min && m < H.to_min : m >= H.from_min || m < H.to_min;
        if (!inside) out.push(this.breach(l, "outside_hours", k.t, careNight(k.t, H)));
      }
      fast = l.limits.max_mms !== null && v > l.limits.max_mms ? fast + 1 : 0;
      if (fast === 2) out.push(this.breach(l, "too_fast", k.t, String(Math.floor(k.t / 3600))));          // two in a row: one odd reading says nothing
    }
    if (l.limits.zone) for (const m of locZoneMoves(mine, l.limits.zone)) if (m.what === "left") out.push(this.breach(l, "left_zone", m.t, String(m.t)));
    return out.filter((b): b is GcBreach => b !== null);
  }
  /** Not back in time: said once, half an hour after the end. It is never made a theft by itself. */
  lateNow(): GcBreach[] {
    return this.loans.filter((l) => l.out && !l.back && !l.ended && this.guard.now() >= l.until + CARE_LOAN.late_s).map((l) => this.breach(l, "late_back", l.until, String(l.until))).filter((b): b is GcBreach => b !== null);
  }

  // ---- the second tracker
  pair(x: { unit: string; main: string; backup: string; every_s: number; hint: string; by: string }): GdRes {
    if (!this.guard.item(x.unit)) return gdCareNo("not_protected");
    if (!this.may(x.by, GUARDING.guard.protect)) return gdCareNo("not_allowed");
    if (!x.main.trim() || !x.backup.trim() || x.main === x.backup || this.trackers.some((t) => t.unit !== x.unit && [t.main, t.backup].some((d) => d === x.main || d === x.backup))) return gdCareNo("tracker");
    if (!Number.isSafeInteger(x.every_s) || x.every_s < CARE_PAIR.every_s[0] || x.every_s > CARE_PAIR.every_s[1]) return gdCareNo("pace");
    const t = this.guard.now();
    this.trackers = [...this.trackers.filter((y) => y.unit !== x.unit), { ...x, main_t: t, backup_t: t, battery: null, said: [] }];
    return { ok: true };
  }
  /** Where the second tracker sits: for the owner's side only. */
  hint(unit: string, who: string): string | null { return this.may(who, GUARDING.guard.protect) ? this.trackers.find((t) => t.unit === unit)?.hint ?? null : null; }
  heard(device: string, t: number, battery: number | null = null): void {
    const x = this.trackers.find((y) => y.main === device || y.backup === device);
    if (!x || t > this.guard.now()) return;
    if (device === x.main) { if (t > x.main_t) { x.main_t = t; x.said = x.said.filter((s) => s !== "main"); } }
    else { if (t > x.backup_t) { x.backup_t = t; x.said = x.said.filter((s) => s !== "backup"); }
      if (battery !== null) { x.battery = battery; if (battery > CARE_PAIR.warn_percent) x.said = x.said.filter((s) => s !== "battery"); } }
  }
  /** Which trackers speak now and which one to believe. Looking changes nothing. */
  pairLook(unit: string, main_every_s: number, main_battery: number | null = null): { main: boolean; second: boolean; use: string | null; low: boolean } | null {
    const x = this.trackers.find((y) => y.unit === unit);
    if (!x) return null;
    const now = this.guard.now(), main = locSilence(x.main_t, main_every_s, now, main_battery) !== "silent", second = now - x.backup_t <= x.every_s * CARE_PAIR.missed;
    // The second one counts only when it spoke after the first fell silent: otherwise the thing may simply be without a network.
    return { main, second, use: main ? x.main : second && x.backup_t > x.main_t ? x.backup : null, low: x.battery !== null && x.battery <= CARE_PAIR.warn_percent };
  }
  /** What to say about the pair now; each thing is said once until it changes. */
  pairState(unit: string, main_every_s: number, main_battery: number | null = null): { use: string | null; says: ("tamper" | "backup_silent" | "backup_battery")[] } {
    const x = this.trackers.find((y) => y.unit === unit), l = this.pairLook(unit, main_every_s, main_battery), says: ("tamper" | "backup_silent" | "backup_battery")[] = [];
    if (!x || !l) return { use: null, says };
    const once = (k: string, w: (typeof says)[number]): boolean => { if (x.said.includes(k)) return false; x.said.push(k); says.push(w); return true; };
    if (l.use === x.backup && once("main", "tamper")) this.guard.watch(unit, [], [{ alarm: "tamper", t: x.main_t }]);
    if (!l.second) once("backup", "backup_silent");
    if (l.low) once("battery", "backup_battery");
    return { use: l.use, says };
  }

  // ---- health, read from LynkMotion
  healthOf(unit: string): GcHealth | null { const h = this.guard.item(unit) ? this.health(unit) : null; return h ? { service: h.service, unsafe: h.unsafe } : null; }

  // ---- the evidence pack
  evidence(unit: string, from: number, to: number, by: string): { pack: Record<string, unknown>; fingerprint: string } | null {
    const i = this.guard.item(unit), inside = (t: number): boolean => t >= from && t <= to;
    if (!i || !this.may(by, CARE_PACK.give) || ![from, to].every(Number.isSafeInteger) || to <= from || to - from > CARE_PACK.days_max * 86_400) return null;
    const alarm = (a: GdAlarm): object => ({ alarm: a.alarm, level: a.level, t: a.t, ended: a.ended });
    const pack = {
      unit, from, to, made: this.guard.now(), by,
      protection: { moved_m: i.moved_m, hours: i.hours !== null, zone: i.zone !== null, trackers: this.trackers.some((t) => t.unit === unit) ? 2 : 1, certified_stop: i.certified_stop },
      alarms: this.guard.alarms.filter((a) => a.unit === unit && inside(a.t)).map(alarm),
      theft: i.theft && i.theft.t <= to ? { since: i.theft.t, by: i.theft.by } : null,
      links: this.guard.links.filter((l) => l.unit === unit && l.ends >= from).map((l) => ({ to: l.to, ends: l.ends, stopped: l.stopped, opened: l.opened })),
      safe_stops: this.guard.stops.filter((s) => s.unit === unit && inside(s.asked)).map((s) => ({ asked: s.asked, by: s.by, second: s.second, state: s.state, reason: s.reason })),
      lent: this.loans.filter((l) => l.unit === unit && l.out && l.out.t <= to && (l.back?.t ?? to) >= from).map((l) => ({ kind: l.kind, out: l.out!.t, back: l.back?.t ?? null })),
    };
    return { pack, fingerprint: shaHex(sha256(shaUtf8(JSON.stringify(pack)))) };
  }
}

const careNight = (t: number, h: { to_min: number; offset_min: number }): string => String(Math.floor((t / 60 + h.offset_min - h.to_min) / 1440));
function careKey(b: GcBreach, l: GcLoan): string {
  return b.what === "outside_hours" ? careNight(b.t, l.limits.hours!) : b.what === "too_fast" ? String(Math.floor(b.t / 3600)) : String(b.t);
}
