const VR_PROGRAMS = ["MZ", "\x7fELF", "#!", "PK\x03\x04", "Rar!", "7z\xbc\xaf"];
const VR_MP4 = { avc1: "h264", avc3: "h264", hvc1: "h265", hev1: "h265", vp08: "vp8", vp09: "vp9", av01: "av1", mp4v: "mpeg4" };
const VR_WEBM = { V_VP8: "vp8", V_VP9: "vp9", V_AV1: "av1" };
class VrStop extends Error {
    why;
    constructor(why) {
        super(why);
        this.why = why;
    }
}
const vrBad = () => { throw new VrStop("damaged"); };
/** A whole number of n bytes; exact up to 2^53, which is far above any size or length that can be kept. */
function vrNum(b, i, n) { if (i < 0 || i + n > b.length)
    vrBad(); let v = 0; for (let k = 0; k < n; k++)
    v = v * 256 + b[i + k]; return v; }
const vrText = (b, a, z) => { let s = ""; for (let i = a; i < z && i < b.length; i++)
    s += String.fromCharCode(b[i]); return s; };
function* vrBoxes(b, from, end) {
    for (let i = from; i + 8 <= end;) {
        let n = vrNum(b, i, 4), head = 8;
        const name = vrText(b, i + 4, i + 8);
        if (n === 1) {
            n = vrNum(b, i + 8, 8);
            head = 16;
        }
        else if (n === 0)
            n = end - i;
        if (n < head || i + n > end)
            vrBad();
        yield [name, i + head, i + n];
        i += n;
    }
}
function vrFind(b, a, z, ...path) {
    for (const [name, x, y] of vrBoxes(b, a, z))
        if (name === path[0])
            return path.length === 1 ? [x, y] : vrFind(b, x, y, ...path.slice(1));
    return null;
}
function vrMp4(b) {
    const moov = vrFind(b, 0, b.length, "moov") ?? vrBad(), h = vrFind(b, moov[0], moov[1], "mvhd") ?? vrBad();
    const long = vrNum(b, h[0], 1) === 1, scale = vrNum(b, h[0] + (long ? 20 : 12), 4), length = long ? vrNum(b, h[0] + 24, 8) : vrNum(b, h[0] + 16, 4);
    const out = { type: "mp4", w: 0, h: 0, ms: scale ? Math.floor(length * 1000 / scale) : 0, codec: "", sound: false };
    for (const [name, a, z] of vrBoxes(b, moov[0], moov[1])) {
        if (name !== "trak")
            continue;
        const hd = vrFind(b, a, z, "mdia", "hdlr"), kind = hd ? vrText(b, hd[0] + 8, hd[0] + 12) : "";
        if (kind === "soun")
            out.sound = true;
        if (kind !== "vide" || out.codec)
            continue;
        const tk = vrFind(b, a, z, "tkhd"), sd = vrFind(b, a, z, "mdia", "minf", "stbl", "stsd");
        if (!tk || !sd)
            return vrBad();
        const m = tk[0] + (vrNum(b, tk[0], 1) === 1 ? 52 : 40), w = Math.floor(vrNum(b, m + 36, 4) / 65536), hh = Math.floor(vrNum(b, m + 40, 4) / 65536);
        const turned = vrNum(b, m, 4) === 0 && vrNum(b, m + 4, 4) !== 0; // filmed with the phone upright: kept lying down, shown turned
        out.w = turned ? hh : w;
        out.h = turned ? w : hh;
        out.codec = VR_MP4[vrText(b, sd[0] + 12, sd[0] + 16)] ?? "other";
    }
    return out;
}
function vrVar(b, i, keep) {
    const first = vrNum(b, i, 1);
    let n = 1;
    while (n <= 8 && !(first & (0x80 >> (n - 1))))
        n++;
    if (n > 8)
        vrBad();
    if (keep)
        return [vrNum(b, i, n), i + n];
    let v = first & ((0x80 >> (n - 1)) - 1), all = v === (0x80 >> (n - 1)) - 1;
    for (let k = 1; k < n; k++) {
        const x = vrNum(b, i + k, 1);
        v = v * 256 + x;
        all &&= x === 255;
    }
    return [all ? -1 : v, i + n];
}
function* vrParts(b, from, end) {
    for (let i = from; i < end;) {
        const [k, i2] = vrVar(b, i, true), [n, i3] = vrVar(b, i2, false), z = n < 0 ? end : i3 + n;
        if (k === 0x1f43b675)
            return; // the pictures begin: what we need stands before them
        if (z > end)
            vrBad();
        yield [k, i3, z];
        i = z;
    }
}
const vrName = (b, a, z) => vrText(b, a, z).replace(/\0+$/, "");
function vrWebm(b) {
    const out = { type: "webm", w: 0, h: 0, ms: 0, codec: "", sound: false };
    for (const [k, a, z] of vrParts(b, 0, b.length)) {
        if (k === 0x1a45dfa3) {
            let kind = "";
            for (const [k2, a2, z2] of vrParts(b, a, z))
                if (k2 === 0x4282)
                    kind = vrName(b, a2, z2);
            if (kind !== "webm")
                throw new VrStop("not_a_video");
        }
        if (k !== 0x18538067)
            continue;
        for (const [k2, a2, z2] of vrParts(b, a, z)) {
            if (k2 === 0x1549a966) {
                let scale = 1_000_000, length = 0;
                for (const [k3, a3, z3] of vrParts(b, a2, z2)) {
                    if (k3 === 0x2ad7b1)
                        scale = vrNum(b, a3, z3 - a3);
                    if (k3 === 0x4489) {
                        const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
                        length = z3 - a3 === 4 ? v.getFloat32(a3) : z3 - a3 === 8 ? v.getFloat64(a3) : vrBad();
                    }
                }
                if (!(length >= 0 && length < 1e12))
                    vrBad();
                out.ms = Math.trunc(length * scale / 1_000_000);
            }
            if (k2 !== 0x1654ae6b)
                continue;
            for (const [k3, a3, z3] of vrParts(b, a2, z2)) {
                if (k3 !== 0xae)
                    continue;
                let t = 0, codec = "", w = 0, h = 0;
                for (const [k4, a4, z4] of vrParts(b, a3, z3)) {
                    if (k4 === 0x83)
                        t = vrNum(b, a4, z4 - a4);
                    if (k4 === 0x86)
                        codec = vrName(b, a4, z4);
                    if (k4 === 0xe0)
                        for (const [k5, a5, z5] of vrParts(b, a4, z4)) {
                            if (k5 === 0xb0)
                                w = vrNum(b, a5, z5 - a5);
                            if (k5 === 0xba)
                                h = vrNum(b, a5, z5 - a5);
                        }
                }
                if (t === 2)
                    out.sound = true;
                if (t === 1 && !out.codec) {
                    out.w = w;
                    out.h = h;
                    out.codec = VR_WEBM[codec] ?? "other";
                }
            }
        }
    }
    return out;
}
export function readVideo(b) {
    if (!b.length)
        return { refused: "empty" };
    const head = vrText(b, 0, 16);
    if (VR_PROGRAMS.some((p) => head.startsWith(p)))
        return { refused: "program" };
    const mp4 = head.slice(4, 8) === "ftyp";
    if ((!mp4 && !head.startsWith("\x1a\x45\xdf\xa3")) || (mp4 && head.slice(8, 12) === "qt  "))
        return { refused: "not_a_video" }; // QuickTime: most browsers cannot play it
    try {
        const out = mp4 ? vrMp4(b) : vrWebm(b);
        return out.codec && out.w && out.h && out.ms ? out : { refused: "damaged" };
    }
    catch (e) {
        if (e instanceof VrStop)
            return { refused: e.why };
        throw e;
    }
}
