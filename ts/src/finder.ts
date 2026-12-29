/** Finding a lost thing through phones of people who chose to help (LynkGuard, section 7B; rules in catalog/protection.v1.json finder).
 *  The first half is the port of core/finder.py (contract/vectors/finder.v1.json; `python3 tools/finder_vectors.py` after a change).
 *  LiveFinder is the owner's side on LiveGuard: which thing has a tag, what is marked as lost, who looked. The locked places come
 *  through a door that opens them on the owner's own device; LynkOmni cannot read them, and nobody learns whose phone it was. */
import { GUARDING } from "./guarding.generated.js";
import type { GdRes, LiveGuard } from "./guardlive.js";
import { locDistanceM } from "./location.js";

const FNR = GUARDING.finder;
export interface FnFix { t: number; lat: number; lon: number; acc_m: number }
export interface FnOwn { lat: number; lon: number; m: number }
export interface FnPlace { lat: number; lon: number; acc_m: number; since: number; until: number; times: number }
export type FnWhy = "yes" | "off" | "with_its_owner" | "travels_with_me" | "battery" | "no_position" | "own_place";

export const fnPeriod = (t: number, apart: boolean): string => `${apart ? "a" : "n"}${Math.floor(t / (apart ? FNR.apart_s : FNR.near_s))}`;
export function fnPeriods(since: number, now: number): string[] {
  const first = Math.floor(Math.max(since, now - FNR.keep_days * 86_400) / FNR.apart_s), out: string[] = [];
  for (let n = Math.floor(now / FNR.apart_s); n >= first; n--) out.push(`a${n}`);
  return out;
}
export function fnHelps(x: { on: boolean; apart: boolean; follows: boolean; fix: FnFix | null; battery: number | null; own: readonly FnOwn[]; now: number }): FnWhy {
  if (!x.on) return "off";
  if (!x.apart) return "with_its_owner";
  if (x.follows) return "travels_with_me";                              // it warns its own person instead
  if (x.battery !== null && x.battery < FNR.battery_min) return "battery";
  const f = x.fix;
  if (!f || f.acc_m > FNR.acc_max_m || x.now < f.t || x.now - f.t > 60) return "no_position";
  return x.own.some((p) => locDistanceM([f.lat, f.lon], [p.lat, p.lon]) <= p.m + f.acc_m) ? "own_place" : "yes";
}
export const fnOwnOk = (m: number): boolean => Number.isSafeInteger(m) && m >= FNR.private_m[0]! && m <= FNR.private_m[1]!;
export function fnQueue<T extends { t: number; id: string }>(waiting: readonly T[], now: number): T[] {
  return waiting.filter((w) => now >= w.t && now - w.t <= FNR.old_s).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).slice(-FNR.queue_max);
}
export function fnPlaces(found: readonly FnFix[], now: number): FnPlace[] {
  const out: FnPlace[] = [];
  for (const x of found.filter((f) => f.t <= now && Math.abs(f.lat) <= 90_000_000 && Math.abs(f.lon) <= 180_000_000 && f.acc_m >= 0 && f.acc_m <= FNR.acc_max_m).sort((a, b) => a.t - b.t || a.lat - b.lat || a.lon - b.lon)) {
    const l = out[out.length - 1];
    if (l && locDistanceM([l.lat, l.lon], [x.lat, x.lon]) <= FNR.same_place_m) { l.until = x.t; l.times++; if (x.acc_m < l.acc_m) { l.lat = x.lat; l.lon = x.lon; l.acc_m = x.acc_m; } }
    else out.push({ lat: x.lat, lon: x.lon, acc_m: x.acc_m, since: x.t, until: x.t, times: 1 });
  }
  return out.reverse();
}

export interface FnTag { unit: string; tag: string; by: string; lost: { t: number; by: string } | null; back: { t: number; by: string } | null }
const fnNo = (why: string): GdRes => ({ ok: false, why });

export class LiveFinder {
  tags: FnTag[] = [];
  readonly looks: { unit: string; who: string; t: number; ok: boolean }[] = [];
  /** `open`: the places the owner's own device could open for these numbers. `lentOut`: a driver has the thing right now, on time. */
  constructor(public guard: LiveGuard, public open: (tag: string, periods: readonly string[]) => readonly FnFix[] = () => [], public lentOut: (unit: string) => boolean = () => false) {}
  private boss(who: string): boolean { const r = this.guard.people.find((p) => p.id === who)?.role; return !!r && (FNR.look as readonly string[]).includes(r); }
  of(unit: string): FnTag | undefined { return this.tags.find((x) => x.unit === unit); }

  pair(unit: string, tag: string, by: string): GdRes {
    const n = tag.trim();
    if (!this.boss(by)) return fnNo("not_allowed");
    if (!this.guard.item(unit)) return fnNo("not_protected");
    if (!n || this.tags.some((x) => x.tag === n && x.unit !== unit)) return fnNo("tag");
    if (this.of(unit)?.lost) return fnNo("lost_now");                   // its places belong to the tag it was lost with
    this.tags = [...this.tags.filter((x) => x.unit !== unit), { unit, tag: n, by, lost: null, back: null }];
    return { ok: true };
  }
  /** A thing that is lent out on time is with its driver: then a search would follow a person. */
  lost(unit: string, by: string): GdRes {
    const x = this.of(unit);
    if (!this.boss(by)) return fnNo("not_allowed");
    if (!x) return fnNo("no_tag");
    if (this.lentOut(unit)) return fnNo("lent_now");
    if (!x.lost) { x.lost = { t: this.guard.now(), by }; x.back = null; }
    return { ok: true };
  }
  /** Where it was seen since it was marked as lost, newest first; null when this person may not look or it is not lost. */
  look(unit: string, who: string): FnPlace[] | null {
    const x = this.of(unit), now = this.guard.now(), ok = this.boss(who) && !!x?.lost;
    this.looks.push({ unit, who, t: now, ok });
    if (!ok || !x?.lost) return null;
    const from = Math.max(x.lost.t, now - FNR.keep_days * 86_400);
    return fnPlaces(this.open(x.tag, fnPeriods(x.lost.t, now)).filter((f) => f.t >= from), now);
  }
  back(unit: string, by: string): GdRes {
    const x = this.of(unit);
    if (!this.boss(by)) return fnNo("not_allowed");
    if (!x?.lost) return fnNo("not_lost");
    x.lost = null; x.back = { t: this.guard.now(), by };
    return { ok: true };
  }
}
