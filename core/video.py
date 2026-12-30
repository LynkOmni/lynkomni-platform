"""A camera's own pictures, put into ordinary video files without changing one of them (CCTV UPDATE, master blueprint section 89; section B
recording). Pure: pieces of a stream (RTP, RFC 6184 and 7798) become whole pictures, and whole pictures become an MP4 file every player
knows (ISO 14496-12 and 14496-15). Nothing is made smaller, sharper or newer, so evidence stays what the camera saw. A picture with a
missing piece is left out and counted, never mended."""
import struct


class BadVideo(Exception):
    pass


# ---- pieces to pictures ---------------------------------------------------------------------------------------------------------------
class Pictures:
    """Feeds on the packets of one stream and gives whole pictures: {"t": the camera's own time in ticks, "parts": [...], "whole": stands by itself}."""
    MOST = 8 * 1024 * 1024

    def __init__(self, codec):
        if codec not in ("h264", "h265"):
            raise BadVideo("a kind of video LynkCCTV does not record")
        self.codec, self.lost, self.sets = codec, 0, {}
        self._seq = self._t = None
        self._note = []
        self._parts, self._half, self._bad, self._size, self._add, self._past = [], None, False, 0, 0, None

    def feed(self, p):
        if len(p) < 13 or p[0] >> 6 != 2:
            return []
        at, seq, t = 12 + 4 * (p[0] & 15), int.from_bytes(p[2:4], "big"), int.from_bytes(p[4:8], "big")
        if p[0] & 16:
            at += 4 + 4 * int.from_bytes(p[at + 2:at + 4], "big") if len(p) >= at + 4 else len(p)
        end = len(p) - (p[-1] if p[0] & 32 else 0)
        body, out = p[at:end], []
        if self._seq is not None and seq != (self._seq + 1) & 0xFFFF:
            if (seq - self._seq) & 0xFFFF > 0x8000:              # an old packet coming late is not used twice
                return []
            self._bad, self._half = True, None
        self._seq = seq
        if self._t is not None and t != self._t:
            out += self._done()
        self._t = t
        if len(body) > (1 if self.codec == "h264" else 2):
            self._take(body)
        if p[1] & 128:
            out += self._done()
        return out

    def _put(self, n):
        self._size += len(n)
        if self._size > self.MOST:
            self._bad = True
        elif n:
            self._parts.append(n)

    def _take(self, d):
        if self.codec == "h264":
            kind, several, piece, head = d[0] & 31, 24, 28, 1
        else:
            kind, several, piece, head = (d[0] >> 1) & 63, 48, 49, 2
        if kind == several:
            i = head
            while i + 2 <= len(d):
                n = int.from_bytes(d[i:i + 2], "big")
                if not n or i + 2 + n > len(d):
                    self._bad = True
                    return
                self._put(d[i + 2:i + 2 + n])
                i += 2 + n
        elif kind == piece:
            if len(d) <= head + 1:
                self._bad = True
                return
            f = d[head]
            if f & 128:
                self._half = [bytes([(d[0] & 224) | (f & 31)]) if self.codec == "h264" else bytes([(d[0] & 129) | ((f & 63) << 1), d[1]])]
            if self._half is None:
                self._bad = True
                return
            self._half.append(d[head + 1:])
            self._size += len(d)
            if self._size > self.MOST:
                self._bad, self._half = True, None
            elif f & 64:
                n, self._half = b"".join(self._half), None
                self._size -= len(n)
                self._put(n)
        elif kind < several:
            self._put(d)

    def _done(self):
        parts, bad, t = self._parts, self._bad or self._half is not None, self._t
        self._parts, self._half, self._bad, self._size = [], None, False, 0
        if bad:
            self.lost += 1
            return []
        keep, whole, seen = [], False, False
        for n in parts:
            k = n[0] & 31 if self.codec == "h264" else (n[0] >> 1) & 63
            name = ({7: "sps", 8: "pps"} if self.codec == "h264" else {32: "vps", 33: "sps", 34: "pps"}).get(k)
            if name:
                self.sets[name] = n
            elif k in ((1, 5, 6) if self.codec == "h264" else tuple(range(10)) + tuple(range(16, 22)) + (39, 40)):
                keep.append(n)
                seen = seen or k not in (6, 39, 40)
                whole = whole or (k == 5 if self.codec == "h264" else 16 <= k <= 21)
        if not seen:                                             # a message by itself goes with the next picture: a camera's own signature is never dropped
            self._note = (self._note + keep)[-8:]
            return []
        keep, self._note = self._note + keep, []
        if self._past is not None and t < self._past - 0x80000000:       # the camera's 32-bit clock went round
            self._add += 1 << 32
        self._past = t
        return [{"t": t + self._add, "parts": keep, "whole": whole}]


# ---- what the settings say ------------------------------------------------------------------------------------------------------------
class _Bits:
    def __init__(self, d):
        self.d, self.i = d.replace(b"\x00\x00\x03", b"\x00\x00"), 0

    def u(self, n):
        v = 0
        for _ in range(n):
            if self.i >= len(self.d) * 8:
                raise BadVideo("settings that end too early")
            v = v << 1 | (self.d[self.i >> 3] >> (7 - (self.i & 7))) & 1
            self.i += 1
        return v

    def ue(self):
        n = 0
        while not self.u(1):
            n += 1
            if n > 31:
                raise BadVideo("settings that make no sense")
        return (1 << n) - 1 + self.u(n)

    def se(self):
        v = self.ue()
        return (v + 1) // 2 if v & 1 else -(v // 2)


def size(codec, sps):
    """How wide and how high the pictures are, from the camera's own settings."""
    b = _Bits(sps[1:] if codec == "h264" else sps[2:])
    if codec == "h264":
        profile, chroma = b.u(8), 1
        b.u(16)
        b.ue()
        if profile in (100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135):
            chroma = b.ue()
            if chroma == 3:
                b.u(1)
            b.ue(); b.ue(); b.u(1)
            if b.u(1):
                for i in range(8 if chroma != 3 else 12):
                    if b.u(1):
                        last = following = 8
                        for _ in range(16 if i < 6 else 64):
                            if following:
                                following = (last + b.se()) % 256
                            last = following or last
        b.ue()
        way = b.ue()
        if way == 0:
            b.ue()
        elif way == 1:
            b.u(1); b.se(); b.se()
            for _ in range(b.ue()):
                b.se()
        b.ue(); b.u(1)
        w, h, frames = (b.ue() + 1) * 16, (b.ue() + 1) * 16, b.u(1)
        h *= 2 - frames
        if not frames:
            b.u(1)
        b.u(1)
        cx, cy = (1, 2 - frames) if chroma in (0, 3) else (2, (2 if chroma == 1 else 1) * (2 - frames))
    else:
        b.u(4)
        layers = b.u(3)
        b.u(1); b.u(88); b.u(8)
        has = [(b.u(1), b.u(1)) for _ in range(layers)]
        if layers:
            b.u(2 * (8 - layers))
        for p, q in has:
            b.u(88 * p + 8 * q)
        b.ue()
        chroma = b.ue()
        if chroma == 3:
            b.u(1)
        w, h = b.ue(), b.ue()
        cx, cy = {1: (2, 2), 2: (2, 1)}.get(chroma, (1, 1))
    if b.u(1):
        a, c, d, e = b.ue(), b.ue(), b.ue(), b.ue()
        w, h = w - cx * (a + c), h - cy * (d + e)
    if not (16 <= w <= 16_384 and 16 <= h <= 16_384):
        raise BadVideo("a size that makes no sense")
    return w, h


# ---- pictures to a file ---------------------------------------------------------------------------------------------------------------
def _box(name, *parts):
    d = b"".join(parts)
    return struct.pack(">I", len(d) + 8) + name + d


def _full(name, flags, *parts, version=0):
    return _box(name, struct.pack(">I", version << 24 | flags), *parts)


def _u(fmt, *v):
    return struct.pack(">" + fmt, *v)


LINE = _u("9I", 0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000)


def start(codec, sets, rate=90_000):
    """The first part of a file: what kind of video it is and how big."""
    need = ("sps", "pps") if codec == "h264" else ("vps", "sps", "pps")
    if any(k not in sets for k in need):
        raise BadVideo("the camera has not said its settings yet")
    w, h = size(codec, sets["sps"])
    if codec == "h264":
        s, p = sets["sps"], sets["pps"]
        how = _box(b"avcC", bytes([1, s[1], s[2], s[3], 255, 225]), _u("H", len(s)), s, b"\x01", _u("H", len(p)), p)
    else:
        s = sets["sps"][2:].replace(b"\x00\x00\x03", b"\x00\x00")
        how = _box(b"hvcC", b"\x01", s[1:13], _u("HBBBBHB", 0xF000, 0xFC, 0xFD, 0xF8, 0xF8, 0, 0x0F), b"\x03",
                   *(bytes([0x80 | k]) + _u("HH", 1, len(sets[n])) + sets[n] for k, n in ((32, "vps"), (33, "sps"), (34, "pps"))))
    look = _box(b"avc1" if codec == "h264" else b"hvc1", bytes(6), _u("H", 1), bytes(16), _u("HHIIIH", w, h, 0x480000, 0x480000, 0, 1), bytes(32), _u("Hh", 24, -1), how)
    table = _box(b"stbl", _full(b"stsd", 0, _u("I", 1), look), _full(b"stts", 0, _u("I", 0)), _full(b"stsc", 0, _u("I", 0)), _full(b"stsz", 0, _u("II", 0, 0)), _full(b"stco", 0, _u("I", 0)))
    media = _box(b"mdia", _full(b"mdhd", 0, _u("IIIIHH", 0, 0, rate, 0, 0x55C4, 0)), _full(b"hdlr", 0, bytes(4), b"vide", bytes(12), b"video\x00"),
                 _box(b"minf", _full(b"vmhd", 1, bytes(8)), _box(b"dinf", _full(b"dref", 0, _u("I", 1), _full(b"url ", 1))), table))
    return _box(b"ftyp", b"isom", _u("I", 512), b"isomiso6mp41") + _box(b"moov", _full(b"mvhd", 0, _u("IIIIIH", 0, 0, 1000, 0, 0x10000, 0x100), bytes(10), LINE, bytes(24), _u("I", 2)),
        _box(b"trak", _full(b"tkhd", 3, _u("IIIII", 0, 0, 1, 0, 0), bytes(8), _u("HHHH", 0, 0, 0, 0), LINE, _u("II", w << 16, h << 16)), media),
        _box(b"mvex", _full(b"trex", 0, _u("IIIII", 1, 1, 0, 0, 0))))


def more(number, at, pictures, last):
    """The next part of a file: some pictures, each with how long it stays. at: ticks since the file began; last: how long the last one stays."""
    long = [b["t"] - a["t"] for a, b in zip(pictures, pictures[1:])] + [last]
    if min(long) < 0:
        raise BadVideo("pictures out of order")
    data = [b"".join(_u("I", len(n)) + n for n in p["parts"]) for p in pictures]
    rows = b"".join(_u("III", d, len(x), 0x2000000 if p["whole"] else 0x1010000) for d, x, p in zip(long, data, pictures))

    def head(offset):
        return _box(b"moof", _full(b"mfhd", 0, _u("I", number)), _box(b"traf", _full(b"tfhd", 0x20000, _u("I", 1)), _full(b"tfdt", 0, _u("Q", at), version=1),
                    _full(b"trun", 0x701, _u("Ii", len(pictures), offset), rows)))
    return head(len(head(0)) + 8) + _box(b"mdat", *data)
