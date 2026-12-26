/** A health device and the cloud (MED, section 121; services/health.py is the other side). The device works for days alone: everything it
 *  writes stands in its own log first. When there is internet it brings what the cloud does not have, then takes what the others wrote.
 *  An entry leaves the queue only when the cloud names it. One that the cloud set aside is shown with its reason and stays in the log.
 *  Sending again never writes anything twice, and a failed round loses nothing: it waits a little longer each time and tries again. */
import { HEALTH_CLOUD } from "./healthcloud.generated.js";
import type { LiveMed, MedOp } from "./medcare.js";

export interface MedCloudDoor {
  take(entries: readonly MedOp[]): Promise<{ got: string[]; aside: { id: string | null; why: string }[]; clock_ahead: boolean }>;
  give(after: number): Promise<{ entries: MedOp[]; at: number; more: boolean }>;
}
export interface MedSyncKept { got: string[]; aside: [string, string][]; at: number }
/** Only these words are ever shown (owner rule): queued, sent, accepted, confirmed, failed. */
export type MedSyncState = "queued" | "sent" | "accepted" | "failed";

export class LiveMedSync {
  private readonly got: Set<string>;
  private readonly aside: Map<string, string>;
  private away = new Set<string>();
  private at: number;
  private busy: Promise<boolean> | null = null;
  private fails = 0;
  private nextTry = 0;
  clockAhead = false;
  constructor(private readonly M: LiveMed, private readonly door: MedCloudDoor, private readonly now: () => number, kept: MedSyncKept = { got: [], aside: [], at: 0 }) { this.got = new Set(kept.got); this.aside = new Map(kept.aside); this.at = kept.at; }

  /** What the device writes down beside its log, so a restart goes on from here. */
  keep(): MedSyncKept { return { got: [...this.got], aside: [...this.aside], at: this.at }; }
  queue(): MedOp[] { return this.M.log.all().filter((o) => !this.got.has(o.id) && !this.aside.has(o.id)); }
  setAside(): { id: string; why: string }[] { return [...this.aside].map(([id, why]) => ({ id, why })); }
  state(id: string): MedSyncState { return this.got.has(id) ? "accepted" : this.aside.has(id) ? "failed" : this.away.has(id) ? "sent" : "queued"; }
  due(): boolean { return this.now() >= this.nextTry; }

  /** One round. Two rounds never run at once. False when the internet went away; nothing is lost and the next one starts where this ended. */
  round(): Promise<boolean> { return (this.busy ??= this.go().finally(() => { this.busy = null; })); }
  private async go(): Promise<boolean> {
    try {
      for (let q = this.queue(); q.length; q = this.queue()) {
        const l = q.slice(0, HEALTH_CLOUD.most_in_a_batch); this.away = new Set(l.map((o) => o.id));
        const r = await this.door.take(l); this.clockAhead = r.clock_ahead; let moved = 0;
        for (const id of r.got) if (this.away.has(id)) { this.got.add(id); moved++; }
        for (const x of r.aside) if (x.id && this.away.has(x.id)) { this.aside.set(x.id, x.why); moved++; }
        this.away = new Set(); if (!moved) throw new Error("the cloud named nothing");
      }
      for (let more = true; more;) { const r = await this.door.give(this.at); this.M.join(r.entries); for (const o of r.entries) { this.got.add(o.id); this.aside.delete(o.id); } more = r.more && r.at > this.at; this.at = Math.max(this.at, r.at); }
      this.fails = 0; this.nextTry = 0; return true;
    } catch { this.away = new Set(); this.nextTry = this.now() + Math.min(300_000, 5_000 * 2 ** this.fails++); return false; }
  }
}
