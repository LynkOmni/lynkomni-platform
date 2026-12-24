"""How a phone or tracker gets its record to the cloud when there is no network (blueprint section 49, the six no-network layers;
rules in catalog/location-sending.v1.json). The reference; ts/src/locsend.ts is the port and contract/vectors/location-sending.v1.json
(tools/location_send_vectors.py) proves they agree to the byte.

A device keeps everything first. This module decides what goes next and by which way, and packs one or two positions, with the device's
own check mark, small enough to fit, once sealed, in a single text message or satellite message. It never seals (services/sealing.py)
and never sends."""
import base64
import hashlib
import hmac
import json
import os
import struct

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "location-sending.v1.json"), encoding="utf-8") as _f:
    SEND = json.load(_f)
WAYS = {w["id"]: w for w in SEND["ways"]}
NO_PLACE = 65_535                        # in the accuracy box: this message has no position
SEALED_EXTRA = 60                        # what services/sealing.py adds
HEAD, POINT, OLDER = ">8sBB", ">IIiiHH", ">BHiiHH"


def tag(device):
    """Eight bytes that name the device to the cloud and to nobody else."""
    return hashlib.sha256(b"lynk-loc|" + device.encode()).digest()[:8]


def check(key, body, size=8):
    return hmac.new(key, body, hashlib.sha256).digest()[:size]


def ways(kind, within):
    """The ways to use now for this kind of message, among those within reach (and allowed by the plan and the partner)."""
    if kind not in SEND["kinds"]:
        raise ValueError("this never travels without a network")
    can = [w["id"] for w in SEND["ways"] if w["id"] in within and kind in w["kinds"]]
    return can if kind == "sos" else can[:1]


def state(tried):
    """What the device may show: only the cloud says more than sent."""
    return "sent" if tried else "queued"


# ---- the queue on the device
def let_go(waiting, limit=None):
    """Makes room on a full device: (what stays, how many were let go)."""
    limit, out, gone = SEND["queue"]["waiting_max"] if limit is None else limit, list(waiting), 0
    while len(out) > limit:
        half = len(out) // 2
        stay = [x for i, x in enumerate(out) if i == 0 or i >= half or i % 2 == 0 or x.get("kind", "position") != "position"]
        if len(stay) == len(out):
            break                        # nothing but calls for help and alerts is left: they all stay
        gone += len(out) - len(stay)
        out = stay
    return out, gone


def batch(waiting):
    """The next upload: the oldest first, by the device's own count."""
    return sorted(waiting, key=lambda x: x["seq"])[:SEND["queue"]["batch"]]


def right_time(t, clock, sent, got, way):
    """The time of a position: put right only when the way is direct, so the difference really is the clock's."""
    off = got - sent
    return t + off if clock != "satellite" and way == "network" and abs(off) > SEND["clock"]["device_off_s"] else t


# ---- one small message
def _acc(x):
    return NO_PLACE if x.get("lat") is None else min(NO_PLACE - 1, x["acc_m"])


def _speed(x):
    return NO_PLACE if x.get("speed_mms") is None else min(NO_PLACE - 1, x["speed_mms"] // 100)


def pack(key, device, kind, points, battery=None):
    """The newest position first; an older one rides along when it fits. A message without a position still goes: an SOS never waits."""
    if kind not in SEND["kinds"] or not points:
        raise ValueError("nothing to send")
    a = points[0]
    body = struct.pack(HEAD, tag(device), 16 + SEND["kinds"].index(kind), 255 if battery is None else battery)
    body += struct.pack(POINT, a["seq"], a["t"], a.get("lat") or 0, a.get("lon") or 0, _acc(a), _speed(a))
    for b in points[1:SEND["text"]["points"]]:
        n, s = a["seq"] - b["seq"], a["t"] - b["t"]
        if b.get("lat") is not None and 0 < n < 256 and 0 <= s < 65_536:
            body += struct.pack(OLDER, n, s, b["lat"], b["lon"], _acc(b), _speed(b))
    return body + check(key, body)


def _point(seq, t, lat, lon, acc, speed):
    x = {"seq": seq, "t": t}
    if acc != NO_PLACE:
        x.update(lat=lat, lon=lon, acc_m=acc)
        if speed != NO_PLACE:
            x["speed_mms"] = speed * 100
    return x


def unpack(blob, key_of):
    """key_of(tag) gives the device's key, or None. A wrong check mark, size or version is refused as a whole."""
    h, p, o = struct.calcsize(HEAD), struct.calcsize(POINT), struct.calcsize(OLDER)
    if len(blob) not in (h + p + 8, h + p + o + 8):
        raise ValueError("not a location message")
    body, mark = blob[:-8], blob[-8:]
    who, v, battery = struct.unpack(HEAD, body[:h])
    key = key_of(who)
    if key is None or not hmac.compare_digest(check(key, body), mark):
        raise PermissionError("not from this device")
    if v >> 4 != 1 or (v & 15) >= len(SEND["kinds"]):
        raise ValueError("unknown version")
    points = [_point(*struct.unpack(POINT, body[h:h + p]))]
    if len(body) > h + p:
        n, s, *rest = struct.unpack(OLDER, body[h + p:])
        points.append(_point(points[0]["seq"] - n, points[0]["t"] - s, *rest))
    return {"tag": who, "kind": SEND["kinds"][v & 15], "battery": None if battery == 255 else battery, "points": points}


def to_text(sealed):
    out = SEND["text"]["prefix"] + base64.urlsafe_b64encode(sealed).decode().rstrip("=")
    if len(out) > SEND["text"]["max_chars"]:
        raise ValueError("too long for one text message")
    return out


def from_text(text):
    text, p = text.strip(), SEND["text"]["prefix"]
    if not text.startswith(p):
        raise ValueError("not a location message")
    raw = text[len(p):]
    return base64.b64decode(raw + "=" * (-len(raw) % 4), altchars=b"-_", validate=True)
