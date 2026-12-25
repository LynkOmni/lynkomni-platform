/** Connecting a real camera on the recorder's screen (CCTV UPDATE, master blueprint section 89; improvement 22; catalog/cctv.v1.json
 *  connect): look, choose, sign in, "Connected", or the one thing to fix. The camera is spoken to only by services/camera_connect.py on
 *  the recorder itself, behind CameraDoor. A password goes through and is never kept, shown again or logged here. */
import { CCTV_RULES } from "./cctv.generated.js";

export type CcFix = (typeof CCTV_RULES.connect.fixes)[number];
export interface CcFound { id: string; address: string; name: string; hardware: string }
export type CcTry = { ok: true; maker: string; model: string; first_picture_ms: number; clock_off_s: number } | { ok: false; why: CcFix };
export interface CameraDoor { find(): CcFound[]; connect(address: string, user: string, password: string): CcTry }
/** Each trouble in plain words, and what to do about it. */
export const CC_WORDS = {
  not_home: ["cv_n_answer", "cv_n_none_how"], no_answer: ["cv_n_answer", "cv_n_none_how"], wrong_password: ["cv_n_wrong", "cv_n_wrong_how"], locked: ["cv_n_locked", "cv_n_locked_how"], no_password: ["cv_n_need", "ga_need_how"],
  no_standard: ["cv_n_stream", "cv_n_stream_how"], no_stream: ["cv_n_stream", "cv_n_stream_how"], no_picture: ["cv_n_picture", "cv_n_picture_how"], bad_answer: ["cv_n_picture", "cv_n_bad_how"],
} as const satisfies Record<CcFix, readonly [string, string]>;

export class LiveConnect {
  found: CcFound[] | null = null;
  chosen: CcFound | null = null;
  said: CcTry | null = null;
  constructor(private door: CameraDoor) {}
  look(): void { this.found = this.door.find(); this.chosen = null; this.said = null; }
  choose(id: string): void { this.chosen = this.found?.find((c) => c.id === id) ?? null; this.said = null; }
  /** One try for one press: a camera may lock itself, so nothing is tried again by itself. */
  go(user: string, password: string): boolean {
    if (!this.chosen) return false; this.said = password ? this.door.connect(this.chosen.address, user.trim(), password) : { ok: false, why: "no_password" }; return this.said.ok;
  }
  get ready(): boolean { return this.said?.ok === true; }
  clear(): void { this.found = null; this.chosen = null; this.said = null; }
}
/** Sample cameras for the emulator and the tests: any password connects, unless the review panel asks for a trouble. */
export class SandboxCameraDoor implements CameraDoor {
  why: CcFix | null = null; empty = false; clock = 0;
  find(): CcFound[] { return this.empty ? [] : [{ id: "f1", address: "http://192.168.1.21/onvif/device_service", name: "Camera 21", hardware: "Dome 4" }, { id: "f2", address: "http://192.168.1.22/onvif/device_service", name: "Camera 22", hardware: "Bullet 2" }]; }
  connect(): CcTry { return this.why ? { ok: false, why: this.why } : { ok: true, maker: "Sample Maker", model: "Dome 4", first_picture_ms: 812, clock_off_s: this.clock }; }
}
