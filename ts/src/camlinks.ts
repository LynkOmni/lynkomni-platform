/** Links that show somebody outside one camera as it is now, or one alarm (CCTV UPDATE 89; catalog/cctv.v1.json "links"). A link carries the
 *  viewer's name and a reason, ends by itself, can be stopped at once, and every opening is written down; its code is kept only as its
 *  fingerprint. People are blurred unless the manager says why not; covered parts stay covered. Links to a kept moment stay in camlive.ts. */
import { CCTV_RULES } from "./cctv.generated.js";
import { cmNo, type CmRes } from "./camlive.js";
import type { LiveCameraAlarms } from "./camalarmlive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

export interface CkLink { id: string; camera: string; /** The alarm it shows, or empty for the camera as it is now. */ alarm: string; viewer: string; why: string; clear: boolean; until: number; stopped: boolean; opened: number[]; code: string; by: string }
export class LiveCameraLinks {
  all: CkLink[] = [];
  constructor(private alarms: LiveCameraAlarms) {}
  private get cams(): LiveCameraAlarms["c"] { return this.alarms.c; }
  private may(by: string, camera: string): boolean { return this.cams.may(by, "decide") && this.cams.can(by, camera, "export"); }
  /** `minutes` is one of the times a person can choose for this kind of link. */
  make(x: { camera: string; alarm?: string; viewer: string; why: string; minutes: number; clear?: boolean }, code: string, by: string): CmRes {
    const c = this.cams.camera(x.camera), al = x.alarm ? this.alarms.alarms.find((a) => a.id === x.alarm && a.camera === x.camera) : null; if (!c || (x.alarm && !al)) return cmNo("no_camera"); if (!this.may(by, x.camera)) return cmNo("not_allowed");
    if (!x.viewer.trim()) return cmNo("name_missing"); if (!x.why.trim()) return cmNo("reason_missing"); if (code.length < 16) return cmNo("code");
    const times: readonly number[] = x.alarm ? CCTV_RULES.links.hours.map((h) => h * 60) : CCTV_RULES.links.live_minutes; if (!times.includes(x.minutes)) return cmNo("times");
    const id = this.cams.id("ck"); this.all.push({ id, camera: x.camera, alarm: x.alarm ?? "", viewer: x.viewer.trim().slice(0, 60), why: x.why.trim().slice(0, 200), clear: !!x.clear, until: this.cams.now() + x.minutes * 60, stopped: false, opened: [], code: shaHex(sha256(shaUtf8(code))), by }); this.cams.note("shared", by, id); return { ok: true, id };
  }
  open(code: string): CkLink | null { const d = shaHex(sha256(shaUtf8(code))), l = this.all.find((q) => q.code === d); if (!l || !this.on(l)) return null; l.opened.push(this.cams.now()); this.cams.note("share_opened", null, l.id); return l; }
  /** A link ends at its time, when it is stopped, and when its camera was taken down. */
  on(l: CkLink): boolean { return !l.stopped && this.cams.now() < l.until && !!this.cams.camera(l.camera); }
  running(camera?: string): CkLink[] { return this.all.filter((l) => this.on(l) && (!camera || l.camera === camera)); }
  stop(id: string, by: string): CmRes { const l = this.all.find((q) => q.id === id); if (!l || !this.on(l)) return cmNo("ended"); if (!this.cams.may(by, "decide")) return cmNo("not_allowed"); l.stopped = true; this.cams.note("share_stopped", by, id); return { ok: true, id }; }
}
