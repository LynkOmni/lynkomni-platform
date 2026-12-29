/** LynkJobs on LynkMap (build section 8B; catalog/map-places.v1.json jobs-map): jobs near the person on the one map, each with its name, and its pay for who cannot see it, and the
 *  way to an open job. The map, its colours and its settings are LynkMap's own (ts/src/pagemap.ts); this file only says what stands where.
 *  Jobs from home are not on it. The person's home is only the start of the way on their own device, never a mark with a name. */
import type { JsLook, LiveSeek } from "./jobseek.js";
import type { JbJob, LiveJobs } from "./jobslive.js";
import { juPay } from "./jobsui.js";
import type { JuLook } from "./jobsui.js";
import type { JyTime } from "./jobsway.js";
import { PageMap } from "./pagemap.js";
import type { PmShow } from "./pagemap.js";

export interface JobMapHost { t: (k: string, v?: Record<string, string | number>) => string; look: () => JuLook; H: () => LiveJobs; S: () => LiveSeek; person: string;
  /** What the person searches now, the jobs they pressed, the open job and the way of travelling they chose. */
  now: () => { find: JsLook; only: readonly string[]; open: string; way: string }; ways: (j: JbJob) => JyTime[] }

export class JobMap {
  readonly list: PageMap; readonly one: PageMap;
  constructor(private h: JobMapHost) { const t = (k: string, v?: Record<string, string | number>): string => h.t(k === "of_show_all" ? "jo_map_all" : k, v); this.list = new PageMap(t, "joMap", () => this.many()); this.one = new PageMap(t, "joWay", () => this.single()); }
  /** The open jobs with a place that fit what the person searches. */
  private placed(): JbJob[] { const H = this.h.H(); return this.h.S().find({ ...this.h.now().find }, this.h.person).jobs.map((x) => H.job(x.id)!).filter((j) => j.spot && j.where !== "remote"); }
  any(): boolean { return this.placed().length > 0; }
  private item(j: JbJob, on: boolean): PmShow["items"][number] { const L = this.h.look(); return { id: j.id, at: [j.spot!.lat, j.spot!.lon], text: [...j.title].length > 16 ? `${[...j.title].slice(0, 15).join("").trimEnd()}…` : j.title, name: `${j.title}, ${juPay(L, j)}, ${j.town}`, on }; }
  private many(): PmShow | null { const l = this.placed(), only = this.h.now().only; return l.length ? { label: this.h.t("jo_map"), act: "jo:spot", offer: { near: true }, items: l.map((j) => this.item(j, only.includes(j.id))) } : null; }
  private single(): PmShow | null {
    const { open, way } = this.h.now(), j = this.h.H().job(open); if (!j?.spot || j.where === "remote") return null; const all = this.h.ways(j), w = all.find((x) => x.way === way) ?? all[0];
    return { label: this.h.t("jo_go"), act: "jo:spot", items: [{ ...this.item(j, true), text: "•" }], ...(w ? { also: [w.line[0]!], paths: [{ pts: w.line }] } : {}) };
  }
}
