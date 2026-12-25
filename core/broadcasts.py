"""What ships (AIS) and aircraft (ADS-B) say about themselves on the open radio (section 7B; catalog/broadcasts.v1.json), read from
the user's own receiver or the licensed partner into whole numbers. Nothing here is kept. The TypeScript port is
ts/src/broadcasts.ts; contract/vectors/broadcasts.v1.json proves they agree (`python3 tools/broadcasts_vectors.py`)."""
import json
import os
import re

from core.tracker_in import scaled

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "broadcasts.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
CHARS = "@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_ !\"#$%&'()*+,-./0123456789:;<=>?"


def _round(n, num, den):
    v = (2 * abs(n) * num + den) // (2 * den)
    return -v if n < 0 else v


class _Bits:
    def __init__(s, payload, fill):
        s.b = "".join(format((ord(c) - 48) - (8 if ord(c) - 48 > 40 else 0), "06b") for c in payload)
        s.b = s.b[:len(s.b) - fill] if fill else s.b

    def u(s, at, n):
        return int(s.b[at:at + n] or "0", 2)

    def i(s, at, n):
        v = s.u(at, n)
        return v - (1 << n) if v >> (n - 1) else v

    def text(s, at, chars):
        return "".join(CHARS[s.u(at + 6 * k, 6)] for k in range(chars) if at + 6 * k + 6 <= len(s.b)).split("@")[0].rstrip()


def _ais_one(b, t):
    """One whole AIS message, or None when it is of a kind that is not used."""
    kind, mmsi = b.u(0, 6), format(b.u(8, 30), "09d")
    out = {"kind": "vessel", "id": mmsi, "t": t}
    if mmsi[:3] in REG["distress_prefix"]:
        out["distress"] = True
    if kind in (1, 2, 3, 18) and len(b.b) >= 144:
        o = 0 if kind != 18 else -4                                       # a small boat's message leaves its status and turn out
        lon, lat, sog, cog = b.i(61 + o, 28), b.i(89 + o, 27), b.u(50 + o, 10), b.u(116 + o, 12)
        if abs(lon) <= 108_000_000 and abs(lat) <= 54_000_000:
            out.update(lat=_round(lat, 5, 3), lon=_round(lon, 5, 3))
        if sog < 1023:
            out["speed_mms"] = _round(sog, 463, 9)
        if cog < 3600:
            out["course_cdeg"] = cog * 10
        if kind != 18 and str(b.u(38, 4)) in REG["vessel_status"]:
            out["status"] = REG["vessel_status"][str(b.u(38, 4))]
    elif kind == 27 and len(b.b) >= 94:                                   # the short message satellites hear
        lon, lat, sog, cog = b.i(44, 18), b.i(62, 17), b.u(79, 6), b.u(85, 9)
        if abs(lon) <= 108_000 and abs(lat) <= 54_000:
            out.update(lat=_round(lat, 5000, 3), lon=_round(lon, 5000, 3), satellite=True)
        if sog < 63:
            out["speed_mms"] = _round(sog, 4630, 9)
        if cog < 360:
            out["course_cdeg"] = cog * 100
    elif kind == 5 and len(b.b) >= 240:
        out["name"] = b.text(112, 20)
    elif kind == 24 and b.u(38, 2) == 0 and len(b.b) >= 160:
        out["name"] = b.text(40, 20)
    else:
        return None
    return out


def _ais(text, t, good, bad):
    parts = {}
    for n, line in enumerate(text.splitlines(), 1):
        line = line.strip()
        if not line:
            continue
        m = re.fullmatch(r"!([A-Z]{2}VD[MO]),(\d),(\d),(\d?),([AB12]?),([0-W`-w]*),([0-5])\*([0-9A-Fa-f]{2})", line)
        if not m:
            bad.append({"line": n, "why": "not_readable"})
            continue
        total = 0
        for c in line[1:].split("*")[0].encode():
            total ^= c
        if int(m[8], 16) != total:
            bad.append({"line": n, "why": "checksum"})
            continue
        of, k, key = int(m[2]), int(m[3]), (m[4], m[5])
        if of == 1:
            one = _ais_one(_Bits(m[6], int(m[7])), t)
        else:
            if k == 1:
                parts[key] = [n, of, m[6]]
            elif key in parts and parts[key][1] == of and len(parts[key]) == k + 1:
                parts[key].append(m[6])
            else:
                bad.append({"line": n, "why": "part_missing"})
                continue
            if k < of:
                continue
            one = _ais_one(_Bits("".join(parts.pop(key)[2:]), int(m[7])), t)
        if one:
            good.append(one)
    bad.extend({"line": p[0], "why": "part_missing"} for p in parts.values())


def _plane(hexid, t, name, lat, lon, feet, knots, track, ground):
    out = {"kind": "aircraft", "id": hexid.upper(), "t": t}
    if name:
        out["name"] = name
    la, lo = scaled(lat, 1_000_000), scaled(lon, 1_000_000)
    if la is not None and lo is not None and abs(la) <= 90_000_000 and abs(lo) <= 180_000_000:
        out.update(lat=la, lon=lo)
    h, v, c = scaled(feet, 381, 1250), scaled(knots, 4630, 9), scaled(track, 100)
    if h is not None:
        out["height_m"] = h
    if v is not None and v >= 0:
        out["speed_mms"] = v
    if c is not None and 0 <= c <= 36000:
        out["course_cdeg"] = c % 36000
    if ground:
        out["status"] = "on_ground"
    return out


def read(source, text, t):
    """{"heard": [...], "bad": [{"line", "why"}]}. `t` is when it was heard: the radio itself carries no full time."""
    if source not in REG["sources"]:
        raise ValueError("unknown source")
    good, bad = [], []
    if source == "ais":
        _ais(text, t, good, bad)
    elif source == "sbs":
        for n, line in enumerate(text.splitlines(), 1):
            f = [x.strip() for x in line.split(",")]
            if not line.strip():
                continue
            if f[0] != "MSG" or len(f) < 22 or not re.fullmatch(r"[0-9A-Fa-f]{6}", f[4]):
                bad.append({"line": n, "why": "not_readable"})
                continue
            good.append(_plane(f[4], t, f[10], f[14], f[15], f[11], f[12], f[13], f[21] in ("1", "-1")))
    else:
        try:
            o = json.loads(text, parse_float=str, parse_int=str)
            rows = o["aircraft"]
            if not isinstance(rows, list):
                raise ValueError
        except (ValueError, KeyError, TypeError):
            return {"heard": [], "bad": [{"line": 1, "why": "not_readable"}]}
        for n, a in enumerate(rows, 1):
            if not isinstance(a, dict) or not re.fullmatch(r"[0-9A-Fa-f]{6}", str(a.get("hex", ""))):
                bad.append({"line": n, "why": "not_readable"})
                continue
            old = scaled(a.get("seen_pos", "0"), 1) or 0
            feet = a.get("alt_baro", "")
            good.append(_plane(a["hex"], t - max(0, old), str(a.get("flight", "")).strip(), a.get("lat", ""), a.get("lon", ""), "" if feet == "ground" else feet, a.get("gs", ""), a.get("track", ""), feet == "ground"))
    return {"heard": good, "bad": sorted(bad, key=lambda b: b["line"])}
