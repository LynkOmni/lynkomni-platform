"""What a video really is, read from its own bytes, never from its name (LynkAds Studio, owner 25 December 2026; build section 12).
MP4 and WebM only. Gives {type, w, h, ms, codec, sound} as a person sees it (a video held upright on a phone counts as upright), or
{refused: why}. Python reference; ts/src/videoread.ts must agree on contract/vectors/video-read.v1.json (tools/video_read_vectors.py)."""
import struct

PROGRAMS = (b"MZ", b"\x7fELF", b"#!", b"PK\x03\x04", b"Rar!", b"7z\xbc\xaf")
MP4_CODEC = {b"avc1": "h264", b"avc3": "h264", b"hvc1": "h265", b"hev1": "h265", b"vp08": "vp8", b"vp09": "vp9", b"av01": "av1", b"mp4v": "mpeg4"}
WEBM_CODEC = {"V_VP8": "vp8", "V_VP9": "vp9", "V_AV1": "av1"}


class _Bad(Exception): pass


class _Other(Exception): pass


def _u(b, i, n):
    if i < 0 or i + n > len(b): raise _Bad
    return int.from_bytes(b[i:i + n], "big")


# ---- MP4: boxes of a length and a four-letter name
def _boxes(b, i, end):
    while i + 8 <= end:
        n, name, head = _u(b, i, 4), b[i + 4:i + 8], 8
        if n == 1: n, head = _u(b, i + 8, 8), 16
        elif n == 0: n = end - i
        if n < head or i + n > end: raise _Bad
        yield name, i + head, i + n
        i += n


def _find(b, i, end, *path):
    for name, a, z in _boxes(b, i, end):
        if name == path[0]:
            if len(path) == 1: return a, z
            return _find(b, a, z, *path[1:])
    return None


def _mp4(b):
    moov = _find(b, 0, len(b), b"moov")
    if not moov: raise _Bad
    h = _find(b, *moov, b"mvhd")
    if not h: raise _Bad
    long = _u(b, h[0], 1) == 1
    scale, length = (_u(b, h[0] + 20, 4), _u(b, h[0] + 24, 8)) if long else (_u(b, h[0] + 12, 4), _u(b, h[0] + 16, 4))
    out = {"type": "mp4", "w": 0, "h": 0, "ms": length * 1000 // scale if scale else 0, "codec": "", "sound": False}
    for name, a, z in _boxes(b, *moov):
        if name != b"trak": continue
        hd = _find(b, a, z, b"mdia", b"hdlr")
        kind = b[hd[0] + 8:hd[0] + 12] if hd else b""
        if kind == b"soun": out["sound"] = True
        if kind != b"vide" or out["codec"]: continue
        tk, sd = _find(b, a, z, b"tkhd"), _find(b, a, z, b"mdia", b"minf", b"stbl", b"stsd")
        if not tk or not sd: raise _Bad
        m = tk[0] + (52 if _u(b, tk[0], 1) == 1 else 40)
        w, hh = _u(b, m + 36, 4) >> 16, _u(b, m + 40, 4) >> 16
        turned = _u(b, m, 4) == 0 and _u(b, m + 4, 4) != 0                 # filmed with the phone upright: kept lying down, shown turned
        out["w"], out["h"] = (hh, w) if turned else (w, hh)
        out["codec"] = MP4_CODEC.get(b[sd[0] + 12:sd[0] + 16], "other")
    return out


# ---- WebM: numbered parts, each with its own length
def _num(b, i, keep):
    first = _u(b, i, 1); n = 1
    while n <= 8 and not first & (0x80 >> (n - 1)): n += 1
    if n > 8: raise _Bad
    v = _u(b, i, n)
    if keep: return v, i + n
    v &= (1 << (7 * n)) - 1
    return (-1 if v == (1 << (7 * n)) - 1 else v), i + n


def _parts(b, i, end):
    while i < end:
        k, i = _num(b, i, True); n, i = _num(b, i, False)
        z = end if n < 0 else i + n
        if k == 0x1F43B675: return                                          # the pictures begin: what we need stands before them
        if z > end: raise _Bad
        yield k, i, z
        i = z


def _webm(b):
    out = {"type": "webm", "w": 0, "h": 0, "ms": 0, "codec": "", "sound": False}
    kind = ""
    for k, a, z in _parts(b, 0, len(b)):
        if k == 0x1A45DFA3:
            for k2, a2, z2 in _parts(b, a, z):
                if k2 == 0x4282: kind = b[a2:z2].rstrip(b"\0").decode("latin-1")
            if kind != "webm": raise _Other
        if k != 0x18538067: continue
        for k2, a2, z2 in _parts(b, a, z):
            if k2 == 0x1549A966:
                scale, length = 1_000_000, 0.0
                for k3, a3, z3 in _parts(b, a2, z2):
                    if k3 == 0x2AD7B1: scale = _u(b, a3, z3 - a3)
                    if k3 == 0x4489:
                        if z3 - a3 not in (4, 8): raise _Bad
                        length = struct.unpack(">f" if z3 - a3 == 4 else ">d", b[a3:z3])[0]
                if not 0 <= length < 1e12: raise _Bad
                out["ms"] = int(length * scale / 1_000_000)
            if k2 != 0x1654AE6B: continue
            for k3, a3, z3 in _parts(b, a2, z2):
                if k3 != 0xAE: continue
                t, codec, w, h = 0, "", 0, 0
                for k4, a4, z4 in _parts(b, a3, z3):
                    if k4 == 0x83: t = _u(b, a4, z4 - a4)
                    if k4 == 0x86: codec = b[a4:z4].rstrip(b"\0").decode("latin-1")
                    if k4 == 0xE0:
                        for k5, a5, z5 in _parts(b, a4, z4):
                            if k5 == 0xB0: w = _u(b, a5, z5 - a5)
                            if k5 == 0xBA: h = _u(b, a5, z5 - a5)
                if t == 2: out["sound"] = True
                if t == 1 and not out["codec"]: out["w"], out["h"], out["codec"] = w, h, WEBM_CODEC.get(codec, "other")
    return out


def read(b):
    b = bytes(b)
    if not b: return {"refused": "empty"}
    if any(b.startswith(p) for p in PROGRAMS): return {"refused": "program"}
    if b[4:8] == b"ftyp": how = _mp4
    elif b[:4] == b"\x1a\x45\xdf\xa3": how = _webm
    else: return {"refused": "not_a_video"}
    if how is _mp4 and b[8:12] == b"qt  ": return {"refused": "not_a_video"}          # a QuickTime file: most browsers cannot play it
    try: out = how(b)
    except _Bad: return {"refused": "damaged"}
    except _Other: return {"refused": "not_a_video"}
    return out if out["codec"] and out["w"] and out["h"] and out["ms"] else {"refused": "damaged"}
