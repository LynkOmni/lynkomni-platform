/** Checking in with one's own phone, only inside the area around the place of work: the port of core/phone_clock.py on the location
 *  core (catalog/phone-clock.v1.json; contract/vectors/phone-clock.v1.json). A position goes in and only a word comes out. */
import { PHONE_CLOCK } from "./phoneclock.generated.js";
import { locDistanceM } from "./location.js";

export type PkSays = (typeof PHONE_CLOCK.says)[number];
export interface PkArea { lat: number; lon: number; radius_m: number }
export interface PkFix { t: number; lat: number; lon: number; acc_m: number; mock?: boolean }

export function pkSays(area: PkArea, fixes: readonly PkFix[], now: number): PkSays {
  const R = PHONE_CLOCK; if (fixes.some((f) => f.mock)) return "made_up";
  let good: PkFix[] = [];
  for (const f of [...fixes].sort((a, b) => a.t - b.t)) {
    if (f.t < now - R.fix_age_s || f.t > now + R.clock_ahead_s || f.acc_m < 0 || f.acc_m > R.accuracy_max_m) continue;
    if (good.length && f.t - good[good.length - 1]!.t < R.fix_apart_s) continue;
    good.push(f);
  }
  good = good.slice(-R.fixes_needed); if (good.length < R.fixes_needed) return "not_sure";
  const away = good.map((f) => [locDistanceM([area.lat, area.lon], [f.lat, f.lon]), f.acc_m] as const);
  return away.every(([d]) => d <= area.radius_m) ? "here" : away.every(([d, a]) => d - a > area.radius_m) ? "outside" : "not_sure";
}
