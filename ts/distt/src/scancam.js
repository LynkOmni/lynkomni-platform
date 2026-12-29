import { openCamera } from "./permissions.js";
import { watchCode } from "./qrwatch.js";
export class ScanCam {
    gate;
    found;
    redraw;
    video;
    bars;
    stream = null;
    stop = null;
    state = "off";
    asked = 0;
    eye = 0;
    constructor(gate, found, redraw, video = "kcVideo", bars) {
        this.gate = gate;
        this.found = found;
        this.redraw = redraw;
        this.video = video;
        this.bars = bars;
    }
    el = () => document.getElementById(this.video);
    view() { return { state: this.state, video: this.video, toggle: () => { if (this.state === "on") {
            this.off();
            this.redraw();
        }
        else
            void this.on(); } }; }
    off() { this.asked++; window.clearInterval(this.eye); this.stop?.(); this.stream?.getTracks().forEach((tr) => tr.stop()); this.stream = this.stop = null; if (this.state === "on")
        this.state = "off"; }
    async on() {
        const n = ++this.asked;
        if ((await this.gate.need("camera")) !== "use") {
            this.state = "none";
            this.redraw();
            return;
        }
        const s = await openCamera();
        if (n !== this.asked) {
            s?.getTracks().forEach((tr) => tr.stop());
            return;
        }
        if (!s) {
            this.state = "none";
            this.redraw();
            return;
        }
        this.stream = s;
        this.state = "on";
        this.stop = watchCode(this.el, (text) => { this.off(); this.found(text); }, this.bars);
        this.redraw();
        this.seen();
        this.eye = window.setInterval(() => this.seen(), 200);
    }
    /** Looked at five times a second while it is open: the picture goes back into a newly drawn screen, and the camera closes once the scanner is no longer shown. */
    seen() { const v = this.el(); if (this.stream && !v) {
        this.off();
        return;
    } if (v && this.stream && v.srcObject !== this.stream) {
        v.srcObject = this.stream;
        void v.play().catch(() => undefined);
    } }
}
