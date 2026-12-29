/** Connecting a real camera on the recorder's screen (CCTV UPDATE, master blueprint section 89; improvement 22; catalog/cctv.v1.json
 *  connect): look, choose, sign in, "Connected", or the one thing to fix. The camera is spoken to only by services/camera_connect.py on
 *  the recorder itself, behind CameraDoor. A password goes through and is never kept, shown again or logged here. */
import { CCTV_RULES } from "./cctv.generated.js";
import { mvHome } from "./cammove.js";

export type CcFix = (typeof CCTV_RULES.connect.fixes)[number];
export interface CcFound { id: string; address: string; name: string; hardware: string }
export type CcTry = { ok: true; maker: string; model: string; first_picture_ms: number; clock_off_s: number; video_only?: boolean } | { ok: false; why: CcFix };
export interface CameraDoor { find(): CcFound[]; connect(address: string, user: string, password: string): CcTry; newPassword(camera: string, openLine: boolean): CcCare; newSoftware(camera: string, file: CcFile, code: string): CcSoft }
/** services/camera_care.py on the recorder: the new password comes back once, to be written down. */
export type CcCareFix = "not_private" | "not_taken" | "unsure" | "no_answer";
export type CcCare = { ok: true; password: string } | { ok: false; why: CcCareFix; password?: string };
/** The maker's own file with new software for one camera: its name, its size and the fingerprint worked out on this device. */
export interface CcFile { name: string; bytes: number; print: string }
export type CcSoftFix = "wrong_file" | "too_big" | "no_way" | "not_taken" | "not_back" | "same_as_before" | "no_answer";
export type CcSoft = { ok: true; after: string } | { ok: false; why: CcSoftFix };
export const CC_SOFT_WORDS = {
  wrong_file: ["cv_f_wrong", "cv_f_wrong_how"], too_big: ["cv_f_big", "cv_f_wrong_how"], no_way: ["cv_f_own", "cv_f_own_how"], not_taken: ["cv_f_not", "cv_f_model"], same_as_before: ["cv_f_same", "cv_f_model"], not_back: ["cv_f_back", "cv_f_back_how"], no_answer: ["cv_n_answer", "cv_n_none_how"],
} as const satisfies Record<CcSoftFix, readonly [string, string]>;
/** Each trouble in plain words, and what to do about it. */
export const CC_WORDS = {
  not_home: ["cv_n_answer", "cv_n_none_how"], no_answer: ["cv_n_answer", "cv_n_none_how"], wrong_password: ["cv_n_wrong", "cv_n_wrong_how"], locked: ["cv_n_locked", "cv_n_locked_how"], no_password: ["cv_n_need", "ga_need_how"],
  no_standard: ["cv_n_stream", "cv_n_stream_how"], no_stream: ["cv_n_stream", "cv_n_stream_how"], no_picture: ["cv_n_picture", "cv_n_picture_how"], bad_answer: ["cv_n_picture", "cv_n_bad_how"],
} as const satisfies Record<CcFix, readonly [string, string]>;

/** The address without a name and password that may be in it, or null when it is not on a site's own network. */
export function ccAddress(text: string): string | null {
  const s = text.trim(), m = /^(?:(https?|rtsps?):\/\/)?(?:[^@/\s]*@)?([^/\s]+)(\/\S*)?$/i.exec(s); if (!m || !mvHome(m[2]!.replace(/:\d{1,5}$/, ""))) return null;
  const port = Number(/:(\d{1,5})$/.exec(m[2]!)?.[1] ?? 80); if (port < 1 || port > 65_535) return null; return `${m[1] ? `${m[1].toLowerCase()}://` : ""}${m[2]}${m[1] ? (m[3] ?? "") : ""}`;
}
/** The next time it is this hour at the place; `ahead` is how far its clock is from the world's, in seconds. */
export function ccNextHour(hour: number, now: number, ahead: number): number { const day = Math.floor((now + ahead) / 86_400) * 86_400 + hour * 3_600 - ahead; return day > now ? day : day + 86_400; }
export class LiveConnect {
  found: CcFound[] | null = null;
  chosen: CcFound | null = null;
  said: CcTry | null = null;
  constructor(private door: CameraDoor) {}
  look(): void { this.found = this.door.find(); this.chosen = null; this.said = null; }
  /** A camera that was not found by itself, by the address a person typed: its number on this network, or its video's own address. False when it is neither. */
  typed(text: string): boolean {
    const a = ccAddress(text); if (!a) return false; const c = { id: "typed", address: a, name: a, hardware: "" }; this.found = [...(this.found ?? []).filter((x) => x.id !== "typed"), c]; this.choose("typed"); return true;
  }
  choose(id: string): void { this.chosen = this.found?.find((c) => c.id === id) ?? null; this.said = null; }
  /** One try for one press: a camera may lock itself, so nothing is tried again by itself. */
  go(user: string, password: string): boolean {
    if (!this.chosen) return false; this.said = password ? this.door.connect(this.chosen.address, user.trim(), password) : { ok: false, why: "no_password" }; return this.said.ok;
  }
  get ready(): boolean { return this.said?.ok === true; }
  /** A new password for one camera: the first press may only bring back the warning about the line. */
  care: { camera: string; said: CcCare } | null = null;
  password(camera: string, openLine: boolean): CcCare { this.care = { camera, said: this.door.newPassword(camera, openLine) }; return this.care.said; }
  /** New software for one camera: the file must match the code its maker shows beside it before a byte leaves this device. */
  soft: { camera: string; file: CcFile | null; said: CcSoft | null } | null = null;
  begin(camera: string): void { this.soft = { camera, file: null, said: null }; }
  software(code: string): CcSoft | null {
    const x = this.soft; if (!x) return null; const c = code.toLowerCase().replace(/[^0-9a-f]/g, "");
    return (x.said = !x.file || c.length !== 64 || c !== x.file.print ? { ok: false, why: "wrong_file" } : x.file.bytes > CCTV_RULES.camera_care.most_bytes ? { ok: false, why: "too_big" } : this.door.newSoftware(x.camera, x.file, c));
  }
  /** New software that waits for its hour: the file was already checked against its maker's code, and the camera goes on filming until then. */
  later: { camera: string; at: number; file: CcFile; print: string; said: CcSoft | null }[] = [];
  /** False when the file does not match its code, or the hour is not to come in the next seven days. */
  plan(code: string, at: number, now: number): boolean {
    const x = this.soft, c = code.toLowerCase().replace(/[^0-9a-f]/g, ""); if (!x) return false; if (!x.file || c.length !== 64 || c !== x.file.print) { x.said = { ok: false, why: "wrong_file" }; return false; } if (at <= now || at > now + 7 * 86_400) return false;
    this.later = [...this.later.filter((q) => q.camera !== x.camera), { camera: x.camera, at, file: x.file, print: c, said: null }]; this.soft = null; return true;
  }
  drop(camera: string): void { this.later = this.later.filter((q) => q.camera !== camera); }
  /** Puts on what is due, one camera after another, and gives back those that took it. What was not taken stays, with why, and is never tried again by itself. */
  due(now: number): string[] { const q = this.later.find((x) => !x.said && x.at <= now); if (!q) return []; q.said = this.door.newSoftware(q.camera, q.file, q.print); if (!q.said.ok) return []; this.drop(q.camera); return [q.camera]; }
  clear(): void { this.soft = null; this.care = null; this.found = null; this.chosen = null; this.said = null; }
}
/** Sample cameras for the emulator and the tests: any password connects, unless the review panel asks for a trouble. */
export class SandboxCameraDoor implements CameraDoor {
  care: "not_taken" | "unsure" | "no_answer" | null = null;
  /** The sample cameras cannot hide what is sent to them, like most real ones on a site's own network. */
  newPassword(_camera: string, openLine: boolean): CcCare { const password = "sampLe4camerAonLy7xx"; return !openLine ? { ok: false, why: "not_private" } : this.care === "unsure" ? { ok: false, why: "unsure", password } : this.care ? { ok: false, why: this.care } : { ok: true, password }; }
  soft: CcSoftFix | null = null;
  newSoftware(): CcSoft { return this.soft ? { ok: false, why: this.soft } : { ok: true, after: "2.4" }; }
  why: CcFix | null = null; empty = false; clock = 0;
  find(): CcFound[] { return this.empty ? [] : [{ id: "f1", address: "192.168.1.21", name: "Camera 21", hardware: "Dome 4" }, { id: "f2", address: "192.168.1.22", name: "Camera 22", hardware: "Bullet 2" }]; }
  connect(address = ""): CcTry { if (!this.why && /^rtsps?:/.test(address)) return { ok: true, maker: "", model: "", first_picture_ms: 940, clock_off_s: 0, video_only: true }; return this.why ? { ok: false, why: this.why } : { ok: true, maker: "Sample Maker", model: "Dome 4", first_picture_ms: 812, clock_off_s: this.clock }; }
}
