/** The owner's own words for LynkCCTV's spoken warning (CCTV UPDATE, master blueprint section 89; improvement 34): recorded on this device after
 *  AccessGate said yes, listened to, and used only when the owner says so. LynkCCTV has no made-up voice. The sound goes to the site's
 *  recorder, which speaks it through the camera (services/camera_voice.py). */
import { CCTV_RULES } from "./cctv.generated.js";
/** A recording as an ordinary WAV file: one channel, 16 bits. */
export function voWav(parts, rate) {
    const n = parts.reduce((k, p) => k + p.length, 0), b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer), word = (at, s) => { for (let i = 0; i < 4; i += 1)
        b[at + i] = s.charCodeAt(i); };
    word(0, "RIFF");
    v.setUint32(4, 36 + n * 2, true);
    word(8, "WAVE");
    word(12, "fmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, rate, true);
    v.setUint32(28, rate * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    word(36, "data");
    v.setUint32(40, n * 2, true);
    let at = 44;
    for (const p of parts)
        for (const x of p) {
            v.setInt16(at, Math.round(Math.max(-1, Math.min(1, x)) * 32_767), true);
            at += 2;
        }
    return b;
}
/** Whether somebody spoke: loud enough for at least a second in all. In steps of a fiftieth of a second. */
export function voHeard(parts, rate) {
    const step = Math.floor(rate / 50);
    let loud = 0, n = 0, most = 0;
    for (const p of parts)
        for (const x of p) {
            most = Math.max(most, Math.abs(x));
            if (++n === step) {
                if (most >= 0.03)
                    loud += 1;
                n = 0;
                most = 0;
            }
        }
    return loud >= 50;
}
export class VoiceBox {
    state = "";
    wav = null;
    ms = 0;
    off = null;
    parts = [];
    rate = 48_000;
    /** Starts with a microphone that AccessGate opened; done is called when it ends, by a press or by itself. */
    begin(mic, done) {
        this.drop();
        const X = new AudioContext(), from = X.createMediaStreamSource(mic), node = X.createScriptProcessor(4096, 1, 1);
        this.rate = X.sampleRate;
        this.state = "speaking";
        let n = 0;
        node.onaudioprocess = (e) => { const p = new Float32Array(e.inputBuffer.getChannelData(0)); this.parts.push(p); n += p.length; if (n >= CCTV_RULES.own.voice_s * this.rate) {
            this.end();
            done();
        } };
        from.connect(node);
        node.connect(X.destination);
        this.off = () => { node.onaudioprocess = null; from.disconnect(); node.disconnect(); for (const t of mic.getTracks())
            t.stop(); void X.close(); };
    }
    end() {
        if (this.state !== "speaking")
            return;
        this.off?.();
        this.off = null;
        const n = this.parts.reduce((k, p) => k + p.length, 0);
        this.ms = Math.floor((n * 1000) / this.rate);
        if (voHeard(this.parts, this.rate)) {
            this.wav = voWav(this.parts, this.rate);
            this.state = "ready";
        }
        else {
            this.wav = null;
            this.state = "quiet";
        }
        this.parts = [];
    }
    /** Lets the person hear it before anybody else does. */
    play() { if (!this.wav)
        return; const at = URL.createObjectURL(new Blob([this.wav.slice().buffer], { type: "audio/wav" })), a = new Audio(at); a.onended = () => URL.revokeObjectURL(at); void a.play().catch(() => undefined); }
    drop() { this.off?.(); this.off = null; this.parts = []; this.wav = null; this.ms = 0; this.state = ""; }
}
