/** The camera for LynkCheck's scanner on a person's own device: opened only after LynkOmni's own question (ts/src/permissions.ts AccessGate),
 *  read by watchCode (ts/src/qrwatch.ts), closed as soon as a code is read or the screen is left. No picture is kept or sent. */
import type { BarPicture } from "./barread.js";
import type { AccessGate } from "./permissions.js";
import { openCamera } from "./permissions.js";
import { watchCode } from "./qrwatch.js";
import type { ScanCamera } from "./scanview.js";

export class ScanCam {
  private stream: MediaStream | null = null; private stop: (() => void) | null = null; private state: ScanCamera["state"] = "off"; private asked = 0; private eye = 0;
  constructor(private readonly gate: AccessGate, private readonly found: (text: string) => void, private readonly redraw: () => void, private readonly video = "kcVideo", private readonly bars?: (p: BarPicture) => string | null) {}
  private el = (): HTMLVideoElement | null => document.getElementById(this.video) as HTMLVideoElement | null;
  view(): ScanCamera { return { state: this.state, video: this.video, toggle: () => { if (this.state === "on") { this.off(); this.redraw(); } else void this.on(); } }; }
  off(): void { this.asked++; window.clearInterval(this.eye); this.stop?.(); this.stream?.getTracks().forEach((tr) => tr.stop()); this.stream = this.stop = null; if (this.state === "on") this.state = "off"; }
  private async on(): Promise<void> {
    const n = ++this.asked; if ((await this.gate.need("camera")) !== "use") { this.state = "none"; this.redraw(); return; }
    const s = await openCamera(); if (n !== this.asked) { s?.getTracks().forEach((tr) => tr.stop()); return; }
    if (!s) { this.state = "none"; this.redraw(); return; }
    this.stream = s; this.state = "on"; this.stop = watchCode(this.el, (text) => { this.off(); this.found(text); }, this.bars); this.redraw(); this.seen(); this.eye = window.setInterval(() => this.seen(), 200);
  }
  /** Looked at five times a second while it is open: the picture goes back into a newly drawn screen, and the camera closes once the scanner is no longer shown. */
  private seen(): void { const v = this.el(); if (this.stream && !v) { this.off(); return; } if (v && this.stream && v.srcObject !== this.stream) { v.srcObject = this.stream; void v.play().catch(() => undefined); } }
}
