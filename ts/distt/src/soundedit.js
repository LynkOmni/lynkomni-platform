/** The sound editor's workshop (NOTICE part 4, points 26 to 30): crop, cut, join, volume, even loudness, louder without crackling,
 *  fades, rising, silence and noise removed, clearer voice, bass, middle and treble, speed, pitch, repeats, the picture of the sound and
 *  a vibration made from it. Plain arithmetic on samples: no network, no library, the original is never changed. One channel at
 *  SOUND_EDIT.rate; ts/src/sounds.ts recipeProblems says first whether an edit may be done. */
import { SOUND_EDIT } from "./soundchoice.generated.js";
const SE_RATE = SOUND_EDIT.rate;
const seAt = (ms, rate) => Math.round((ms * rate) / 1000);
const seGain = (db) => 10 ** (db / 20);
const seDb = (x) => (x <= 1e-6 ? -120 : 20 * Math.log10(x));
export const soundMs = (x, rate = SE_RATE) => Math.round((x.length * 1000) / rate);
export const peakDb = (x) => { let m = 0; for (const v of x) {
    const a = Math.abs(v);
    if (a > m)
        m = a;
} return seDb(m); };
/** How loud a sound is to the ear, roughly: the mean of its louder parts (blocks within 10 dB of the loudest), so silence does not count. */
export function loudnessDb(x, rate = SE_RATE) {
    const n = Math.max(1, seAt(100, rate)), blocks = [];
    for (let i = 0; i < x.length; i += n) {
        let s = 0;
        const end = Math.min(x.length, i + n);
        for (let j = i; j < end; j++)
            s += x[j] ** 2;
        blocks.push(s / (end - i));
    }
    const top = Math.max(...blocks, 0), loud = blocks.filter((b) => b >= top / 10);
    return seDb(Math.sqrt(loud.reduce((a, b) => a + b, 0) / Math.max(1, loud.length)));
}
/** One channel, whatever came in. */
export function mixDown(channels) {
    const a = channels[0] ?? new Float32Array(0), out = new Float32Array(a.length);
    for (const c of channels)
        for (let i = 0; i < out.length; i++)
            out[i] = out[i] + (c[i] ?? 0) / channels.length;
    return out;
}
/** Any rate to the editor's own, by straight lines between samples after taking out what the new rate cannot hold. */
export function toRate(x, from, to = SE_RATE) {
    if (from === to)
        return x.slice();
    const src = from > to ? seBiquad(x, "low", to * 0.45, 0, from) : x, n = Math.max(1, Math.round((x.length * to) / from)), out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        const p = (i * from) / to, k = Math.floor(p), f = p - k;
        out[i] = (src[k] ?? 0) * (1 - f) + (src[k + 1] ?? src[k] ?? 0) * f;
    }
    return out;
}
export function joinSounds(parts, rate = SE_RATE) {
    const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0)), soft = seAt(5, rate);
    let at = 0;
    parts.forEach((p, i) => {
        out.set(p, at);
        const m = Math.min(soft, p.length); // a few milliseconds of fade at each join, so no click is heard
        if (i > 0)
            for (let j = 0; j < m; j++)
                out[at + j] = out[at + j] * (j / m);
        if (i < parts.length - 1)
            for (let j = 0; j < m; j++) {
                const k = at + p.length - 1 - j;
                out[k] = out[k] * (j / m);
            }
        at += p.length;
    });
    return out;
}
/** What is left between start and end once the cuts are taken out (times in the original). */
export function cropAndCut(x, r, rate = SE_RATE) {
    const keep = [];
    let at = r.start_ms ?? 0;
    const end = r.end_ms ?? soundMs(x, rate);
    for (const [a, b] of [...(r.cuts ?? []), [end, end]]) {
        if (a > at)
            keep.push(x.slice(seAt(at, rate), Math.min(x.length, seAt(a, rate))));
        at = b;
    }
    return joinSounds(keep, rate);
}
/** Quiet at the beginning and the end taken away, with 30 ms left so nothing is clipped. */
export function trimSilence(x, rate = SE_RATE) {
    const lim = Math.min(seGain(SOUND_EDIT.silence_db), seGain(peakDb(x) - 6)), pad = seAt(30, rate);
    let a = 0, b = x.length - 1;
    while (a < x.length && Math.abs(x[a]) < lim)
        a++;
    while (b > a && Math.abs(x[b]) < lim)
        b--;
    return a >= x.length ? x.slice() : x.slice(Math.max(0, a - pad), Math.min(x.length, b + 1 + pad));
}
/** One standard second-order filter over the whole sound. */
function seBiquad(x, kind, hz, db, rate, q = Math.SQRT1_2) {
    const w = (2 * Math.PI * Math.min(hz, rate * 0.49)) / rate, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = 10 ** (db / 40), r = 2 * Math.sqrt(A) * al;
    const [b0, b1, b2, a0, a1, a2] = kind === "low" ? [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al] : kind === "high" ? [(1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al]
        : kind === "bell" ? [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A]
            : kind === "low_shelf" ? [A * (A + 1 - (A - 1) * c + r), 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - r), A + 1 + (A - 1) * c + r, -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - r]
                : [A * (A + 1 + (A - 1) * c + r), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - r), A + 1 - (A - 1) * c + r, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - r];
    const out = new Float32Array(x.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
        const v = x[i], y = (b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
        x2 = x1;
        x1 = v;
        y2 = y1;
        y1 = y;
        out[i] = y;
    }
    return out;
}
export function toneControl(x, o, rate = SE_RATE) {
    let y = x;
    if (o.bass)
        y = seBiquad(y, "low_shelf", 200, o.bass, rate);
    if (o.middle)
        y = seBiquad(y, "bell", 1500, o.middle, rate, 0.7);
    if (o.treble)
        y = seBiquad(y, "high_shelf", 5000, o.treble, rate);
    return y;
}
/** A voice stands out: rumble below it goes, the part that carries the words comes forward, hiss above it steps back. */
export const clearVoice = (x, rate = SE_RATE) => seBiquad(seBiquad(seBiquad(x, "high", 110, 0, rate), "bell", 2800, 5, rate, 0.8), "high_shelf", 9000, -4, rate);
/** Steady background noise turned down: the sound is split into three bands and each band closes gently whenever it falls to the level of
 *  its own quietest tenth, so the gaps become quiet and what matters is left as it is. */
export function lessNoise(x, rate = SE_RATE) {
    const low = seBiquad(x, "low", 500, 0, rate), rest = x.map((v, i) => v - low[i]), mid = seBiquad(rest, "low", 3000, 0, rate), high = rest.map((v, i) => v - mid[i]);
    const out = new Float32Array(x.length), n = Math.max(1, seAt(20, rate)), floor = seGain(-24);
    for (const band of [low, mid, high]) {
        const rms = [];
        for (let i = 0; i < band.length; i += n) {
            let s = 0;
            const e = Math.min(band.length, i + n);
            for (let j = i; j < e; j++)
                s += band[j] ** 2;
            rms.push(Math.sqrt(s / (e - i)));
        }
        const sorted = [...rms].sort((a, b) => a - b), quiet = sorted[Math.floor(sorted.length / 10)] ?? 0, loud = sorted[sorted.length - 1] ?? 0;
        const open = quiet * 2.5, steady = loud < quiet * 4; // a band with no real gaps is left alone
        let g = 1;
        for (let b = 0; b < rms.length; b++) {
            const want = steady || rms[b] > open || (rms[b + 1] ?? 0) > open ? 1 : floor;
            for (let j = b * n; j < Math.min(band.length, (b + 1) * n); j++) {
                g += (want - g) * (want > g ? 0.01 : 0.002);
                out[j] = out[j] + band[j] * g;
            }
        }
    }
    return out;
}
/** Faster or slower without changing the pitch: overlapping pieces, each slid to where it fits the last one best. */
export function changeSpeed(x, pct, rate = SE_RATE) {
    if (pct === 100 || x.length < seAt(60, rate))
        return x.slice();
    const win = seAt(40, rate), hop = win >> 1, seek = seAt(10, rate), n = Math.max(1, Math.round((x.length * 100) / pct)), out = new Float32Array(n + win), sum = new Float32Array(n + win);
    let last = 0;
    for (let o = 0; o < n; o += hop) {
        const aim = Math.round((o * pct) / 100);
        let best = Math.min(aim, x.length - 1);
        if (o > 0) {
            let top = -Infinity;
            const ref = last + hop;
            for (let d = -seek; d <= seek; d += 4) {
                const p = aim + d;
                if (p < 0 || p >= x.length)
                    continue;
                let s = 0;
                for (let i = 0; i < hop; i += 8)
                    s += (x[p + i] ?? 0) * (x[ref + i] ?? 0);
                if (s > top) {
                    top = s;
                    best = p;
                }
            }
        }
        for (let i = 0; i < win; i++) {
            const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / win);
            out[o + i] = out[o + i] + (x[best + i] ?? 0) * w;
            sum[o + i] = sum[o + i] + w;
        }
        last = best;
    }
    const y = new Float32Array(n);
    for (let i = 0; i < n; i++)
        y[i] = sum[i] > 0.05 ? out[i] / sum[i] : out[i];
    return y;
}
/** Higher or lower by half tones, the length stays. */
export function changePitch(x, half, rate = SE_RATE) {
    if (!half)
        return x.slice();
    const f = 2 ** (half / 12), long = changeSpeed(x, 100 / f, rate), y = new Float32Array(x.length), src = f > 1 ? seBiquad(long, "low", (rate * 0.45) / f, 0, rate) : long;
    for (let i = 0; i < y.length; i++) {
        const p = i * f, k = Math.floor(p), r = p - k;
        y[i] = (src[k] ?? 0) * (1 - r) + (src[k + 1] ?? 0) * r;
    }
    return y;
}
/** Louder without crackling: whatever would pass the ceiling is turned down for a moment, early enough not to be heard. */
export function limitPeaks(x, ceilingDb = SOUND_EDIT.peak_db, rate = SE_RATE) {
    const top = seGain(ceilingDb), look = Math.max(1, seAt(4, rate)), out = new Float32Array(x.length), rel = 1 - Math.exp(-1 / (rate * 0.08));
    let g = 1;
    const need = new Float32Array(x.length + 1).fill(1), deque = [];
    let head = 0;
    for (let i = 0; i < x.length; i++) {
        const a = Math.abs(x[i]);
        need[i] = a > top ? top / a : 1;
    }
    for (let i = 0; i < Math.min(look, x.length); i++) {
        while (deque.length > head && need[deque[deque.length - 1]] >= need[i])
            deque.pop();
        deque.push(i);
    }
    for (let i = 0; i < x.length; i++) {
        const nw = i + look;
        if (nw < x.length) {
            while (deque.length > head && need[deque[deque.length - 1]] >= need[nw])
                deque.pop();
            deque.push(nw);
        }
        while ((deque[head] ?? Infinity) < i)
            head++;
        const want = need[deque[head] ?? i] ?? 1;
        g = want < g ? Math.max(want, g - (1 - want) / look) : g + (want - g) * rel;
        out[i] = x[i] * Math.min(g, need[i]);
    }
    return out;
}
const seScale = (x, db) => { const g = seGain(db); return x.map((v) => v * g); };
export function fades(x, inMs, outMs, rate = SE_RATE) {
    const y = x.slice(), a = Math.min(x.length, seAt(inMs, rate)), b = Math.min(x.length, seAt(outMs, rate));
    for (let i = 0; i < a; i++)
        y[i] = y[i] * Math.sin((Math.PI / 2) * (i / a)) ** 2;
    for (let i = 0; i < b; i++) {
        const k = y.length - 1 - i;
        y[k] = y[k] * Math.sin((Math.PI / 2) * (i / b)) ** 2;
    }
    return y;
}
/** The whole recipe on the original, always in the same order. The person's own volume comes after even loudness, the ceiling last. */
export function applyRecipe(original, r, rate = SE_RATE) {
    let y = cropAndCut(original, r, rate);
    if (r.trim_silence)
        y = trimSilence(y, rate);
    if (r.less_noise)
        y = lessNoise(y, rate);
    if (r.clear_voice)
        y = clearVoice(y, rate);
    y = toneControl(y, { bass: r.bass_db ?? 0, middle: r.middle_db ?? 0, treble: r.treble_db ?? 0 }, rate);
    if (r.speed_pct)
        y = changeSpeed(y, r.speed_pct, rate);
    if (r.pitch)
        y = changePitch(y, r.pitch, rate);
    if (r.even) {
        const now = loudnessDb(y, rate);
        if (now > -100)
            y = seScale(y, SOUND_EDIT.even_db - now);
    }
    if (r.gain_db)
        y = seScale(y, r.gain_db);
    if (r.rising) {
        const from = SOUND_EDIT.rising_from_db, n = y.length * 0.7;
        y = y.map((v, i) => v * seGain(Math.min(0, from * (1 - i / n))));
    }
    y = limitPeaks(y, SOUND_EDIT.peak_db, rate);
    return r.fade_in_ms || r.fade_out_ms ? fades(y, r.fade_in_ms ?? 0, r.fade_out_ms ?? 0, rate) : y;
}
/** The picture of a sound: the highest point of each of n columns, 0 to 100. */
export function soundPicture(x, n) {
    const out = [];
    for (let c = 0; c < n; c++) {
        let m = 0;
        const a = Math.floor((c * x.length) / n), b = Math.max(a + 1, Math.floor(((c + 1) * x.length) / n));
        for (let i = a; i < b && i < x.length; i++)
            m = Math.max(m, Math.abs(x[i]));
        out.push(Math.min(100, Math.round(m * 100)));
    }
    return out;
}
/** A vibration that follows the sound: on and off in milliseconds, at most 20 beats and 10 seconds. */
export function vibrationFrom(x, rate = SE_RATE) {
    const n = seAt(50, rate), lv = [];
    for (let i = 0; i < Math.min(x.length, seAt(10000, rate)); i += n) {
        let s = 0;
        const e = Math.min(x.length, i + n);
        for (let j = i; j < e; j++)
            s += x[j] ** 2;
        lv.push(Math.sqrt(s / (e - i)));
    }
    const top = Math.max(...lv, 0);
    if (top < 0.001)
        return [];
    const out = [];
    let on = true, len = 0;
    for (const v of lv.slice(lv.findIndex((a) => a >= top * 0.4))) {
        const now = v >= top * 0.4;
        if (now === on)
            len += 50;
        else {
            out.push(len);
            on = now;
            len = 50;
        }
        if (out.length >= 39)
            return out;
    }
    if (on && len)
        out.push(len);
    return out.length % 2 ? out : out.slice(0, -1);
}
/** A plain sound file every device can play (WAV, one channel, 16 bits). */
export function wavFile(x, rate = SE_RATE) {
    const b = new ArrayBuffer(44 + x.length * 2), v = new DataView(b), s = (at, t) => { for (let i = 0; i < t.length; i++)
        v.setUint8(at + i, t.charCodeAt(i)); };
    s(0, "RIFF");
    v.setUint32(4, 36 + x.length * 2, true);
    s(8, "WAVEfmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, rate, true);
    v.setUint32(28, rate * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    s(36, "data");
    v.setUint32(40, x.length * 2, true);
    for (let i = 0; i < x.length; i++)
        v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), true);
    return new Uint8Array(b);
}
/** "These two sound alike": the same length within a fifth, and the same rise and fall and brightness; 0 to 100. */
export function alike(a, b) {
    if (Math.min(a.length, b.length) / Math.max(a.length, b.length, 1) < 0.8)
        return 0;
    const shape = (x) => { const p = soundPicture(x, 24), m = Math.max(...p, 1); return p.map((v) => v / m); };
    const bright = (x) => { let n = 0; for (let i = 1; i < x.length; i++)
        if (x[i] >= 0 !== x[i - 1] >= 0)
            n++; return n / Math.max(1, x.length); };
    const p = shape(a), q = shape(b), d = p.reduce((s, v, i) => s + Math.abs(v - q[i]), 0) / p.length, ba = bright(a), bb = bright(b);
    return Math.round(Math.max(0, 1 - d * 2) * (Math.min(ba, bb) / Math.max(ba, bb, 1e-9)) * 100);
}
