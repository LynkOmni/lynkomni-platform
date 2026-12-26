"""Video that a camera signed itself (LynkCCTV, CCTV UPDATE, master blueprint section 89; improvement 20): the open standard ONVIF Media
Signing (version 26.06, a release candidate), for H.264 and H.265. Pure: the pieces of a stream go in, and out comes what the camera's own
signature says about each group of pictures: right, changed, something missing, or not signed. LynkCCTV checks it and keeps it beside its
own seal; it never signs in a camera's name. A signature proves which camera made the video only when that maker's certificate is trusted."""
import hashlib
import struct
from datetime import datetime, timezone

UUID = bytes.fromhex("005bc93f2d715e95ada4796f90877a6f")
GENERAL, HASHES, SIGNATURE, CRYPTO, VENDOR, CHAIN = 1, 2, 3, 4, 5, 6
HASH = {bytes.fromhex(k): v for k, v in {"0609608648016503040201": "sha256", "0609608648016503040202": "sha384", "0609608648016503040203": "sha512"}.items()}
MOST_WAITING = 20_000                                    # pieces without a signature that are held back: a stream that never signs costs nothing more


class BadFile(Exception):
    pass


# ---- the pieces of a stream (NAL units) ------------------------------------------------------------------------------------------------
def _kind(codec, nal):
    """"first": the first part of a whole picture, "picture": any other part of a picture, "note": a message of the camera, None: neither."""
    if codec == "h264":
        t, body = nal[0] & 31, 1
        whole, part, note = t == 5, t == 1, t == 6
    else:
        t, body = nal[0] >> 1 & 63, 2
        whole, part, note = 16 <= t <= 21, t in (0, 1), t in (39, 40)
    if note:
        return "note"
    if not (whole or part) or len(nal) <= body:
        return None
    return "first" if whole and nal[body] & 0x80 else "picture"


def _plain(data):
    """Without the bytes a stream puts in so that nothing looks like the start of a piece."""
    out, zeros = bytearray(), 0
    for b in data:
        if zeros >= 2 and b == 3:
            zeros = 0
            continue
        out.append(b)
        zeros = zeros + 1 if b == 0 else 0
    return bytes(out)


def _tags(data):
    at = 0
    while at + 3 <= len(data):
        tag, n = data[at], int.from_bytes(data[at + 1:at + 3], "big")
        if at + 3 + n > len(data):
            raise ValueError("a tag longer than its note")
        yield tag, at, data[at + 3:at + 3 + n]
        at += 3 + n


def _when(ticks):
    """Whole seconds since 1970, from 100 nanoseconds since 1601."""
    return ticks // 10_000_000 - 11_644_473_600


def note(codec, nal):
    """A camera's signing message, or None when this is another message or a broken one."""
    head = 1 if codec == "h264" else 2
    nal = nal.rstrip(b"\0")
    if len(nal) < head + 20 or nal[head] != 5:
        return None
    at, size = head + 1, 0
    while at < len(nal) and nal[at] == 255:
        size, at = size + 255, at + 1
    if at >= len(nal):
        return None
    size, at = size + nal[at], at + 1
    put_in = len(nal) - at - size - (nal[-1] == 0x80) > 0           # otherwise the stream keeps its pieces apart another way
    whole = _plain(nal[at:]) if put_in else nal[at:]
    if whole[:16] != UUID or len(whole) < size:
        return None
    marks, body = whole[16], whole[17:size]
    x = {"certificate": bool(marks & 0x80), "hash_list": None, "general": None, "signature": None, "chain": None, "maker": None, "algo": None}
    x["raw"] = nal if marks & 0x40 or not put_in else nal[:at] + whole
    try:
        for tag, start, v in _tags(body):
            if tag == GENERAL and v[0] in (1, 2):
                i = 5 + (16 if v[0] == 2 else 8)
                n = (len(v) - i - 6) // 2
                begin = struct.unpack(">q", v[5:13])[0]
                x["general"] = {"part": bool(v[4]), "from": _when(begin), "to": _when(struct.unpack(">q", v[13:21])[0] if v[0] == 2 else begin), "number": int.from_bytes(v[i:i + 4], "big"),
                                "count": int.from_bytes(v[i + 4:i + 6], "big"), "all": v[i + 6:i + 6 + n], "before": v[i + 6 + n:]}
            elif tag == HASHES and v[0] == 1:
                x["hash_list"] = v[1:]
            elif tag == CRYPTO and v[0] == 1:
                x["algo"] = HASH.get(v[2:2 + v[1]])
            elif tag == VENDOR and v[0] == 1:
                words, i = [], 1
                for _ in range(3):
                    words.append(v[i + 1:i + 1 + v[i]].decode("utf-8", "replace").strip("\0"))
                    i += 1 + v[i]
                x["maker"] = {"software": words[0][:60], "serial": words[1][:60], "maker": words[2][:60]}
            elif tag == CHAIN and v[0] == 1 and v[1] == 0:
                x["chain"] = v[2:].rstrip(b"\0")
            elif tag == SIGNATURE and v[0] == 1:
                x["signature"] = v[3:3 + int.from_bytes(v[1:3], "big")]
                # what was signed: everything before this tag, from the first byte of the piece; with the put-in bytes when the camera says so
                if marks & 0x40 and put_in:
                    x["signed"] = _upto(nal, at, 17 + start)
                else:
                    x["signed"] = nal[:at] + whole[:17 + start]
    except (IndexError, ValueError, struct.error):
        return None
    return x


def _upto(nal, at, n):
    """The piece's own bytes up to its n-th plain byte after `at`."""
    i, zeros, seen = at, 0, 0
    while seen < n:
        if zeros >= 2 and nal[i] == 3:
            zeros, i = 0, i + 1
            continue
        zeros = zeros + 1 if nal[i] == 0 else 0
        i, seen = i + 1, seen + 1
    return nal[:i]


# ---- certificates ----------------------------------------------------------------------------------------------------------------------
def _chain(pem, trusted, when):
    """The camera's public key, and what its certificates are worth: "trusted" (they lead to a maker the site trusts), "out_of_time" (they
    do, but were not good at the time on the video) or "unknown"."""
    from cryptography import x509
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives.serialization import Encoding
    certs = x509.load_pem_x509_certificates(pem)
    roots = x509.load_pem_x509_certificates(trusted) if trusted else []
    at = datetime.fromtimestamp(when, timezone.utc)
    links = list(certs)
    root = next((r for r in roots if links[-1].issuer == r.subject), None)
    links += [root] if root and root != links[-1] else []
    good = bool(root)
    for a, b in zip(links, links[1:]):
        try:
            a.verify_directly_issued_by(b)
        except (InvalidSignature, ValueError, TypeError):
            good = False
    in_time = all(c.not_valid_before_utc <= at <= c.not_valid_after_utc for c in links)
    return certs[0].public_key(), "trusted" if good and in_time else "out_of_time" if good else "unknown", hashlib.sha256(certs[0].public_bytes(Encoding.DER)).hexdigest()


def _verified(key, signature, data, algo):
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import ec, padding, rsa
    h = {"sha256": hashes.SHA256, "sha384": hashes.SHA384, "sha512": hashes.SHA512}[algo]()
    try:
        if isinstance(key, ec.EllipticCurvePublicKey):
            key.verify(signature, data, ec.ECDSA(h))
        elif isinstance(key, rsa.RSAPublicKey):
            key.verify(signature, data, padding.PSS(padding.MGF1(h), padding.PSS.AUTO), h)
        else:
            return False
        return True
    except InvalidSignature:
        return False


# ---- the check -------------------------------------------------------------------------------------------------------------------------
class Check:
    """Feeds on the pieces of one stream, in order. `parts` fills with one answer for each signed group: {"from", "to", "number", "state", "missing",
    "changed"}; state is "right", "changed" or "missing"."""

    def __init__(self, codec, trusted=None):
        self.codec, self.trusted = codec, trusted
        self.parts, self.camera, self.known = [], None, None        # known: the least that any certificate in it is worth
        self._wait, self._key, self._algo, self._number, self._before, self._pem = [], None, "sha256", None, None, None
        self.prints = []                                         # the fingerprints of the certificates it was signed with, for a person to compare
        self.loose = 0                                           # pieces that no signature covers

    def feed(self, nal):
        nal = nal.rstrip(b"\0")
        kind = _kind(self.codec, nal) if nal else None
        if not kind:
            return
        if kind == "note":
            n = note(self.codec, nal)
            if n:
                self._note(n)
            return
        self._wait.append((kind, self._h(nal) if self._sure else {a: hashlib.new(a, nal).digest() for a in HASH.values()}))                  # only its fingerprint: the pictures themselves are never held back
        if len(self._wait) > MOST_WAITING:
            self._forget()

    def _h(self, *b):
        return hashlib.new(self._algo, b"".join(b)).digest()

    def _forget(self):
        self.loose += sum(k != "note" for k, _ in self._wait)
        self._wait = []

    def _note(self, n):
        if n["algo"] and n["algo"] != self._algo:
            if self._sure:                                       # what waited was counted another way: it cannot be checked, and is said to be so
                self._forget()
            self._algo, self._before, self._anchor = n["algo"], None, None
        if not self._sure:
            self._sure, self._wait = True, [(k, d[self._algo]) for k, d in self._wait]
        if n["maker"]:
            self.camera = n["maker"]
        when = n["general"]["to"] if n["general"] else int(datetime.now(timezone.utc).timestamp())
        if n["chain"] and n["chain"] != self._pem:
            try:
                self._key, worth, print_ = _chain(n["chain"], self.trusted, when)
                self._pem = n["chain"]
                self.prints.append(print_)
            except ValueError:
                self._key, worth = None, "unknown"
            self.known = min(self.known or worth, worth, key=("unknown", "out_of_time", "trusted").index)
        good = None if n["signature"] is None else bool(self._key) and _verified(self._key, n["signature"], n["signed"], self._algo)
        if n["certificate"]:
            if good is False:
                self._key, self._pem, self.known = None, None, "unknown"              # a certificate message somebody else wrote
            return
        if not n["general"]:
            return
        part = self._group(n, good)
        if good is None:
            part["waits"] = self._h(n["raw"])
            self._wait.append(("note", part["waits"]))                # vouched for by the next signature
        self.parts.append(part)

    def _group(self, n, good):
        """The pieces that waited, against what the camera wrote about them."""
        g, size = n["general"], hashlib.new(self._algo).digest_size
        out = {"from": g["from"], "to": g["to"], "number": g["number"], "state": "changed", "missing": 0, "changed": 0}
        lost = g["number"] - self._number - 1 if self._number is not None else 0
        self._number = g["number"]
        want = [n["hash_list"][i:i + size] for i in range(0, len(n["hash_list"]), size)] if n["hash_list"] else []
        names, other, anchor, ends = [], [], self._anchor, []
        for i, (kind, own) in enumerate(self._wait):
            if kind == "first":
                ends.append(i)
                anchor = own
            names.append(own if kind != "picture" else self._h(anchor or b"\0" * size, own))
            other.append(self._h(want[0], own) if want and kind == "picture" else names[-1])    # when only the first part was touched, the rest still counts as itself
        here = set(want)
        fits = [a in here or b in here for a, b in zip(names, other)]
        cut = self._cut(names, fits, ends, g, want)
        mine = names[:cut]
        if want:
            found = sum(fits[:cut])
            out["changed"] = cut - found
            out["missing"] = max(0, len(want) - cut)
        whole = self._h(*mine) == g["all"] or bool(want) and mine == want       # the list is signed too, so it is as good as the one sum of all
        begins = not any(g["before"]) and g["from"] >= self._to  # a camera that was switched on again starts a new line, later than the one before
        linked = lost > 0 or self._before is None or begins or g["before"] == self._before
        self._to = max(self._to, g["to"])
        if good is not False and self._key and linked:
            if whole and (lost <= 0 or begins):
                out["state"] = "right"
            elif whole or out["missing"] and not out["changed"]:
                out["state"], out["missing"] = "missing", max(out["missing"], 1)
        if good is not None:
            vouched = [names[i] for i in range(cut) if whole and self._wait[i][0] == "note"]
            for p in self.parts:                                 # messages without a signature stand only when a signed one vouches for them
                w = p.pop("waits", None)
                if w and not (good and w in vouched):
                    p["state"] = "changed"
        firsts = [i for i in ends if i < cut]
        if firsts:
            self._anchor = names[firsts[-1]]
        said = want if want and good is not False else mine      # what the camera itself wrote, so one changed group does not spoil the next
        self._before = (said[-1] if g["part"] else said[0]) if said else None
        self._wait = self._wait[cut:]
        return out

    _anchor, _to, _sure = None, 0, False                          # the last whole picture, when the last group ended, and whether the camera has said how it counts

    def _cut(self, names, fits, ends, g, want):
        """Where this group ends among what waited."""
        n = len(want) or g["count"]
        if n <= len(names) and (names[:n] == want or self._h(*names[:n]) == g["all"]):
            return n
        last = max((i for i, x in enumerate(fits) if x), default=-1)
        if not g["part"]:                                        # it goes on until the next whole picture
            after = [e for e in ends if e > max(last, 0)]
            if after:
                return after[0]
        return max(last + 1, min(n, len(names)))

    def take(self):
        """The answers that will not change any more, once. For a recorder that never ends."""
        out = [p for p in self.parts if "waits" not in p]
        self.parts = [p for p in self.parts if "waits" in p]
        return out

    def done(self):
        """The whole answer. Pieces after the last signature are said to be unsigned, never guessed."""
        for p in self.parts:
            if p.pop("waits", None):
                p["state"] = "changed"
        loose = self.loose + sum(k != "note" for k, _ in self._wait)
        return {"state": worst(self.parts) or "not_signed", "known": self.known if self.parts else None, "camera": self.camera, "certificates": self.prints, "parts": self.parts, "unsigned_end": loose}


def worst(parts):
    """The least good of some answers, or None when nothing was signed."""
    had = {p["state"] for p in parts}
    return next((s for s in ("changed", "missing", "right") if s in had), None)


def check(codec, nals, trusted=None):
    c = Check(codec, trusted)
    for n in nals:
        c.feed(n)
    return c.done()


# ---- a video file ----------------------------------------------------------------------------------------------------------------------
def _boxes(b, at=0, end=None):
    end = len(b) if end is None else end
    while at + 8 <= end:
        n, name, head = int.from_bytes(b[at:at + 4], "big"), b[at + 4:at + 8], 8
        if n == 1:
            n, head = int.from_bytes(b[at + 8:at + 16], "big"), 16
        n = n or end - at
        if n < head or at + n > end:
            raise BadFile("a broken file")
        yield name, at + head, at + n
        at += n


def _in(b, path, at=0, end=None):
    for name in path:
        got = next(((s, e) for k, s, e in _boxes(b, at, end) if k == name), None)
        if not got:
            return None
        at, end = got
        if name in (b"stsd",):
            at += 8
    return at, end


def pieces(b):
    """The codec and the pieces of the first picture track of an MP4 file, whole or in parts, exactly as they are in it."""
    u = lambda i, n=4: int.from_bytes(b[i:i + n], "big")
    moov = _in(b, [b"moov"])
    if not moov:
        raise BadFile("not a video file")
    for name, s, e in _boxes(b, *moov):
        stbl = _in(b, [b"mdia", b"minf", b"stbl"], s, e) if name == b"trak" else None
        entry = next(((k, x + 78, y) for k, x, y in _boxes(b, *_in(b, [b"stsd"], *stbl)) if k in (b"avc1", b"avc3", b"hvc1", b"hev1")), None) if stbl else None
        if not entry:
            continue
        codec = "h264" if entry[0].startswith(b"avc") else "h265"
        conf = _in(b, [b"avcC" if codec == "h264" else b"hvcC"], entry[1], entry[2])
        if not conf:
            raise BadFile("a broken file")
        width = (b[conf[0] + (4 if codec == "h264" else 21)] & 3) + 1
        table = {k: x for k, x, _ in _boxes(b, *stbl)}
        spans = []
        if b"stsz" in table and u(table[b"stsz"] + 8):
            z, c = table[b"stsz"], table[b"stsc"]
            sizes = [u(z + 4) or u(z + 12 + 4 * i) for i in range(u(z + 8))]
            co, wide = (table[b"co64"], 8) if b"co64" in table else (table[b"stco"], 4)
            runs, at = [(u(c + 8 + 12 * i), u(c + 12 + 12 * i)) for i in range(u(c + 4))], 0
            for i in range(u(co + 4)):
                many = next(m for f, m in reversed(runs) if f <= i + 1)
                o = u(co + 8 + wide * i, wide)
                for n in sizes[at:at + many]:
                    spans.append((o, n))
                    o += n
                at += many
        for k, x, y in _boxes(b):                               # the parts of a file that was still being written
            if k != b"moof":
                continue
            for k2, x2, y2 in _boxes(b, x, y):
                if k2 != b"traf":
                    continue
                run, tf = _in(b, [b"trun"], x2, y2), _in(b, [b"tfhd"], x2, y2)
                if not run or not tf:
                    continue
                fl, tfl = u(run[0]) & 0xFFFFFF, u(tf[0]) & 0xFFFFFF
                i = run[0] + 8
                o = x - 8 + (u(i) if fl & 1 else 0)
                i += (4 if fl & 1 else 0) + (4 if fl & 4 else 0)
                skip = tf[0] + 8 + (8 if tfl & 1 else 0) + (4 if tfl & 2 else 0) + (4 if tfl & 8 else 0)
                usual = u(skip) if tfl & 16 else 0
                step = 4 * sum(bool(fl & f) for f in (0x100, 0x200, 0x400, 0x800))
                for j in range(u(run[0] + 4)):
                    n = u(i + step * j + (4 if fl & 0x100 else 0)) if fl & 0x200 else usual
                    spans.append((o, n))
                    o += n
        out = []
        for o, n in spans:
            end = o + n
            while o + width <= end:
                m = u(o, width)
                if o + width + m > len(b):
                    raise BadFile("a broken file")
                out.append(b[o + width:o + width + m])
                o += width + m
        return codec, out
    raise BadFile("no pictures in it")
