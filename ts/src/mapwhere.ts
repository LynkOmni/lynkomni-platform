/** Where the person is, for LynkMap (MAP, when location is off; catalog/permissions.v1.json place). It is asked for only by a tap, through
 *  LynkOmni's own card first; the map never waits for it. Every reason it is missing has its own words and its own way out, and a place can
 *  always be chosen by hand. A rough position finds what is near and never guides. The position stays here: nothing is kept or sent. */
import { AccessGate, accessState, pmPlaceSays, watchPlace } from "./permissions.js";
import type { AccessState, Decision, PlaceFix, PlaceSays } from "./permissions.js";
import { PERMISSIONS } from "./permissions.generated.js";

export type MwSays = PlaceSays | "off" | "finding" | "manager";
export interface MwDoor { need: () => Promise<Decision>; state: () => Promise<AccessState>; watch: (on: (f: PlaceFix) => void, bad: (e: 1 | 2 | 3) => void) => () => void }
/** The real device's own door. */
export const mwDevice = (root: () => HTMLElement | null, t: () => (k: string, v?: Record<string, string | number>) => string): MwDoor => {
  const gate = new AccessGate({ root, t, device: "own" }); return { need: () => gate.need("location"), state: () => accessState("location"), watch: watchPlace };
};
export class MapWhere {
  says: MwSays = "off"; fix: PlaceFix | null = null; private stopIt: (() => void) | null = null; private turn = 0;
  constructor(private door: () => MwDoor, private changed: (was: MwSays) => void) {}
  private set(s: MwSays): void { const was = this.says; this.says = s; this.changed(was); }
  get guides(): boolean { return (PERMISSIONS.place.guides as readonly string[]).includes(this.says); }
  get near(): boolean { return (PERMISSIONS.place.finds_near as readonly string[]).includes(this.says); }
  /** Asked for by a tap. The answer comes through changed(). */
  async find(): Promise<void> {
    this.stop(); const n = ++this.turn, d = this.door(); this.set("finding"); const got = await d.need(); if (n !== this.turn) return;
    if (got === "manager") { this.set("manager"); return; }
    if (got !== "use") { const s = await d.state(); if (n === this.turn) this.set(s === "allowed" ? "switched_off" : pmPlaceSays(s, s === "ask" ? 1 : 0)); return; }
    this.stopIt = d.watch((f) => { if (n !== this.turn) return; this.fix = f; this.set(pmPlaceSays("allowed", 0, f.acc_m)); }, (e) => { void d.state().then((s) => { if (n !== this.turn) return; this.fix = null; this.set(pmPlaceSays(s === "ask" && e !== 1 ? "allowed" : s, e)); }); });
  }
  /** Stops following at once and forgets the last position. */
  stop(): void { this.turn++; this.stopIt?.(); this.stopIt = null; this.fix = null; this.says = "off"; }
}
