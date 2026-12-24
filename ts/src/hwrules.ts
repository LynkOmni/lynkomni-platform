/** One page for all hardware (DRIVER UPDATE, blueprint 95): the port of core/hardware.py on catalog/hardware.v1.json. Both agree with
 *  contract/vectors/hardware.v1.json (python3 tools/hardware_vectors.py after a change). */
import { HARDWARE_REG } from "./hwrules.generated.js";
import { shaHex, shaUtf8, sha256 } from "./sha256.js";

export type HwAbilities = Record<string, number | boolean | string[]>;
export interface HwProfile { settings: HwAbilities; signature: string }
export interface HwCheck { ready: boolean; fix: { id: string; fix: string }[] }
const HW_LIMITS = HARDWARE_REG.warnings.limits as Record<string, { reading: string; at_most?: number; at_least?: number }>;

export const hwMayChange = (role: string): boolean => (HARDWARE_REG.may_change as readonly string[]).includes(role);
export const hwMayAllowAgain = (role: string): boolean => (HARDWARE_REG.may_allow_again as readonly string[]).includes(role);
/** The early warnings of one device, most urgent first (D27). A reading the device does not give is never guessed. */
export function hwWarnings(readings: Record<string, number>, lastSeen: number, now: number): string[] {
  return HARDWARE_REG.warnings.order.filter((w) => {
    if (w === "quiet") return now - lastSeen > HARDWARE_REG.warnings.quiet_hours * 3600;
    const lim = HW_LIMITS[w]!, v = readings[lim.reading];
    return v !== undefined && ((lim.at_most !== undefined && v <= lim.at_most) || (lim.at_least !== undefined && v >= lim.at_least));
  });
}
/** The manager's one line at opening (D49): ready, or each device with what to fix first. */
export function hwMorning(devices: { id: string; broken?: boolean; readings: Record<string, number>; last_seen: number }[], now: number): HwCheck {
  const fix = devices.flatMap((d) => { const w = d.broken ? "not_working" : hwWarnings(d.readings, d.last_seen, now)[0]; return w ? [{ id: d.id, fix: w }] : []; });
  return { ready: !fix.length, fix };
}
const hwCanon = (v: unknown): string => Array.isArray(v) ? `[${v.map(hwCanon).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${hwCanon((v as Record<string, unknown>)[k])}`).join(",")}}` : JSON.stringify(v);
export const hwSignature = (settings: HwAbilities): string => shaHex(sha256(shaUtf8(hwCanon(settings))));
/** What a device can do (D45): its profile when the signature matches (D34), otherwise plain mode (D8). */
export function hwAbilities(profile: HwProfile | null | undefined): HwAbilities & { plain: boolean } {
  return profile && profile.signature === hwSignature(profile.settings) ? { plain: false, ...profile.settings } : { plain: true, ...(HARDWARE_REG.profiles.plain as unknown as HwAbilities) };
}
export const hwOffers = (can: HwAbilities, ability: string): boolean => Boolean(can[ability]);
/** Every language on paper (D46): text where the printer knows the script, a sharp picture where it does not. */
export const hwPrintAs = (can: HwAbilities, script: string): "text" | "picture" => (((can["scripts"] as string[] | undefined) ?? []).includes(script) ? "text" : "picture");
/** A device that hangs (D44): restart it, or hand its work to the stand-in after too many restarts in the window. */
export const hwLane = (restarts: number[], now: number): "restart" | "stand_in" => (restarts.filter((t) => now - t <= HARDWARE_REG.lane.window_s).length >= HARDWARE_REG.lane.restarts ? "stand_in" : "restart");
