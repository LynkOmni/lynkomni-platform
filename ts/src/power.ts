/** Backup power of a site (master blueprint 89.9): the port of core/power.py, and the readings of each site with what they mean now. Used by
 *  LynkCCTV's recorder and control room and by LynkGate's control room. Words: pw_ in web/shell. */
import { POWER_RULES } from "./power.generated.js";

export type PwSource = (typeof POWER_RULES.sources)[number];
export type PwState = (typeof POWER_RULES.states)[number];
export interface PwReading { t: number; source: PwSource; /** How full, 0 to 100, and how long it lasts; null when the unit does not say. */ percent: number | null; minutes: number | null; /** The unit itself says it is nearly empty, or that its battery needs a new one. */ low: boolean; worn: boolean }
const pwWhole = (v: unknown, top: number): boolean => v === null || (Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= top);
export const pwProblem = (r: PwReading): "reading" | null => ((POWER_RULES.sources as readonly string[]).includes(r.source) && Number.isSafeInteger(r.t) && pwWhole(r.percent, 100) && pwWhole(r.minutes, POWER_RULES.minutes_max) && typeof r.low === "boolean" && typeof r.worn === "boolean" ? null : "reading");
export function pwState(r: PwReading | null, now: number): PwState {
  if (!r) return "none"; if (now - r.t > POWER_RULES.silent_s) return "quiet";
  if (r.source === "battery") return r.low || (r.percent !== null && r.percent <= POWER_RULES.low_percent) || (r.minutes !== null && r.minutes <= POWER_RULES.low_minutes) ? "low" : "battery";
  return r.worn ? "worn" : "fine";
}
export class LivePower {
  private last = new Map<string, PwReading>();
  constructor(private now: () => number) {}
  /** What the unit at this site said. An older word never replaces a newer one. */
  says(site: string, r: PwReading): boolean { if (pwProblem(r)) return false; const had = this.last.get(site); if (had && had.t > r.t) return false; this.last.set(site, { ...r }); return true; }
  of(site: string): { state: PwState; r: PwReading | null } { const r = this.last.get(site) ?? null; return { state: pwState(r, this.now()), r }; }
  /** A sample unit says the same again, as a real one does every minute; one that went quiet stays quiet. */
  still(): void { for (const [site, r] of this.last) if (this.of(site).state !== "quiet") this.last.set(site, { ...r, t: Math.max(r.t, this.now()) }); }
  /** Does a person have to do something about it? */
  needs(site: string): boolean { return ["low", "battery", "quiet", "worn"].includes(this.of(site).state); }
}
type PwT = (k: string, v?: Record<string, string | number>) => string;
/** The same two parts for a warning: what is so, and what to do. Null unless the battery is nearly empty. */
export function pwWarn(p: { state: PwState; r: PwReading | null }, t: PwT, num: (n: number) => string): { text: string; how: string } | null {
  return p.state === "low" ? { text: pwWords({ ...p, state: "battery" }, t, num), how: t("pw_low") } : null;
}
/** One line in words, nothing where no unit is connected. */
export function pwWords(p: { state: PwState; r: PwReading | null }, t: PwT, num: (n: number) => string): string {
  const m = p.r?.minutes ?? null, left = m === null ? t("pw_battery_unknown") : t("pw_battery", { n: num(m) });
  return p.state === "none" ? "" : p.state === "quiet" ? t("pw_quiet") : p.state === "worn" ? t("pw_worn") : p.state === "battery" ? left : p.state === "low" ? `${left} ${t("pw_low")}` : p.r!.source === "solar" ? (p.r!.percent === null ? t("pw_sun") : t("pw_sun_n", { n: num(p.r!.percent) })) : t("pw_mains");
}
