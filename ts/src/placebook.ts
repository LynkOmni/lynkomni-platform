/** Where a business's own places are (MAP): a name people already use ("Main shop") and the two numbers someone pasted for it. A place no
 *  one placed is found by itself only when it is written exactly like a larger town of the light world, and that is said. Nothing is guessed,
 *  and it never holds where a person or a vehicle is now. */
import type { LocPlace } from "./location.js";

export interface PbPlace { at: LocPlace; by: "person" | "town" | "records" }
export const pbKey = (name: string): string => name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

export class PlaceBook {
  private own = new Map<string, LocPlace>(); private said = new Map<string, string>(); readonly log: { who: string; what: "placed" | "taken_off"; name: string }[] = [];
  /** other: what LynkCRM or another service already knows; town: a larger town with exactly this name. */
  constructor(private other: (name: string) => LocPlace | null = () => null, private town: (name: string) => LocPlace | null = () => null) {}
  set(name: string, at: LocPlace | null, who: string): { ok: boolean; why?: string } {
    if (!pbKey(name)) return { ok: false, why: "tc_why_places" }; if (!at) return { ok: false, why: "fcm_why_place" };
    this.own.set(pbKey(name), [...at]); this.said.set(pbKey(name), name.trim()); this.log.push({ who, what: "placed", name: name.trim() }); return { ok: true };
  }
  /** Every place a person put in, as they wrote it. */
  all(): { name: string; at: LocPlace }[] { return [...this.own].map(([k, at]) => ({ name: this.said.get(k) ?? k, at })); }
  clear(name: string, who: string): boolean { const had = this.own.delete(pbKey(name)); if (had) this.log.push({ who, what: "taken_off", name: name.trim() }); return had; }
  get(name: string): PbPlace | null {
    if (!pbKey(name)) return null; const a = this.own.get(pbKey(name)); if (a) return { at: a, by: "person" }; const b = this.other(name); if (b) return { at: b, by: "records" }; const c = this.town(name); return c ? { at: c, by: "town" } : null;
  }
  missing(names: readonly string[]): string[] { const seen = new Set<string>(); return names.filter((n) => { const k = pbKey(n); if (!k || seen.has(k) || this.get(n)) return false; seen.add(k); return true; }); }
}
