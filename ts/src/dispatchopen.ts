/** Jobs a driver may take themself, and stops made out of the planned order (section 7B; catalog/motion.v1.json open). On
 *  ts/src/dispatchlive.ts and ts/src/dispatchmore.ts. The office opens a job; the first driver it fits who takes it has it. */
import type { DsDriver, DsJob, DsRes, LiveDispatch } from "./dispatchlive.js";
import { dsWay } from "./dispatchlive.js";
import type { LiveDispatchDay } from "./dispatchmore.js";
import { MOTION } from "./motion.generated.js";

const DOP = MOTION.open, dopNo = (why: string): DsRes => ({ ok: false, why });
export class LiveOpenJobs {
  /** The job, and who opened it. */
  private shared = new Map<string, string>();
  constructor(readonly D: LiveDispatch, readonly X: LiveDispatchDay) {}
  private boss(who: string): boolean { return (MOTION.roles.dispatch as readonly string[]).includes(this.D.people.find((p) => p.id === who)?.role ?? ""); }
  isOpen(job: string): boolean { return this.shared.has(job) && this.D.job(job)?.state === "waiting"; }
  share(by: string, job: string, on: boolean): DsRes { const j = this.D.job(job); if (!this.boss(by)) return dopNo("not_allowed"); if (!on) { this.shared.delete(job); return { ok: true }; } if (!j || j.state !== "waiting" || j.clash) return dopNo("not_waiting"); this.shared.set(job, by); return { ok: true }; }
  private fits(j: DsJob, d: DsDriver): boolean { return j.skills.every((s) => d.skills.includes(s)) && d.room - this.D.open(d.id).reduce((n, x) => n + x.load, 0) >= j.load; }
  /** What this driver may take now, nearest first. Whoever is off duty sees none; one that does not fit them is not shown. */
  list(d: DsDriver): { job: string; metres: number | null }[] {
    if (!d.on_duty) return []; return [...this.shared.keys()].filter((id) => this.isOpen(id) && this.fits(this.D.job(id)!, d)).map((job) => ({ job, metres: d.place ? dsWay(d.place, this.D.job(job)!.place) : null })).sort((a, b) => (a.metres ?? 0) - (b.metres ?? 0) || (a.job < b.job ? -1 : 1));
  }
  /** Only with the internet, because two drivers must never both have it. */
  take(job: string, d: DsDriver, online: boolean): DsRes {
    if (!online) return dopNo("online"); const by = this.shared.get(job), j = this.D.job(job); if (!by || !j || j.state !== "waiting") return dopNo("gone"); if (!d.on_duty) return dopNo("off_duty"); if (!this.fits(j, d)) return dopNo("does_not_fit"); if (this.D.open(d.id).length >= DOP.most) return dopNo("too_many");
    const r = this.D.offer(job, d.id, by); if (!r.ok) return r; this.shared.delete(job); return this.D.answer(job, d.id, true);
  }
  /** The last stop a driver reached today before earlier ones of the plan, and which are still to do. Null while the order holds. A
   *  reason is never guessed. */
  ahead(who: string, driver: string): { job: string; still: string[] } | null {
    const rows = this.X.beside(who, driver)?.rows ?? [], last = rows.filter((r) => r.came !== null && r.order !== null).sort((a, b) => b.came! - a.came!)[0]; if (!last) return null;
    const still = rows.filter((r) => r.order !== null && r.order < last.order! && r.came === null && !["done", "failed", "cancelled"].includes(r.state)).map((r) => r.job); return still.length ? { job: last.job, still } : null;
  }
}
