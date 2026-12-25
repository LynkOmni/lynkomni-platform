"""One adapter for every tracker (section 7B; catalog/trackers.v1.json): what a phone, a tracker, a vehicle's own data or a trip
file sends becomes the location core's positions. Numbers are read from their digits, never as floats. The TypeScript port is
ts/src/trackerin.ts; contract/vectors/trackers.v1.json proves they agree (`python3 tools/trackers_vectors.py` after a change)."""
import datetime
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "trackers.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
DEC = re.compile(r"^([+-]?)(\d{1,12})(?:\.(\d{1,20}))?$", re.A)
ISO = re.compile(r"^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d):(\d\d)(?:\.\d+)?(Z|[+-]\d\d:?\d\d)$", re.A)
FIELDS = ("lat", "lon", "t", "acc_m", "speed", "engine_on", "good")


def scaled(text, num, den=1):
    """A written number times num/den, rounded half away from zero, or None."""
    m = DEC.match(str(text).strip())
    if not m:
        return None
    frac = m[3] or ""
    top, low = int(m[2] + frac) * num, den * 10 ** len(frac)
    v = (2 * top + low) // (2 * low)
    return -v if m[1] == "-" else v


def day_s(y, mo, d, h, mi, s):
    try:
        return int((datetime.datetime(y, mo, d, h, mi, s) - datetime.datetime(1970, 1, 1)).total_seconds())
    except ValueError:
        return None


def when(text, unit):
    if unit != "iso":
        n = re.fullmatch(r"\d{1,16}", str(text).strip(), re.A)
        return None if not n else int(n[0]) if unit == "s" else int(n[0]) // 1000
    m = ISO.match(str(text).strip())
    t = day_s(*(int(x) for x in m.groups()[:6])) if m else None
    if t is None:
        return None
    z = m[7].replace(":", "")
    return t if z == "Z" else t - (1 if z[0] == "+" else -1) * (int(z[1:3]) * 3600 + int(z[3:5]) * 60)


def speed(text, unit):
    v = scaled(text, *REG["speed_units"][unit])
    return None if v is None or v < 0 else v


def fix(device, row, speed_unit, time_unit):
    """One position from named written values, or the reason it is none."""
    t = when(row.get("t", ""), time_unit)
    if t is None:
        return None, "no_time"
    lat, lon = scaled(row.get("lat", ""), 1_000_000), scaled(row.get("lon", ""), 1_000_000)
    if lat is None or lon is None:
        return None, "no_place"
    acc = scaled(row["acc_m"], 1) if row.get("acc_m") not in (None, "") else None
    out = {"device": device, "seq": t, "t": t, "lat": lat, "lon": lon, "acc_m": REG["acc_m"]["default"] if acc is None or acc < 0 else acc}
    if row.get("speed") not in (None, ""):
        v = speed(row["speed"], speed_unit)
        if v is not None:
            out["speed_mms"] = v
    if row.get("good") is False or str(row.get("good", "")).lower() in ("0", "false"):
        out["suspect"] = True
    if row.get("engine_on") is not None and str(row["engine_on"]) != "":
        out["engine_on"] = str(row["engine_on"]).lower() in ("1", "true")
    return out, None


# ---- NMEA 0183: RMC gives the place, time and speed; a GGA of the same second gives how good it is
def _nmea_deg(v, side):
    m = re.fullmatch(r"(\d{2,3})(\d\d(?:\.\d{1,10})?)", v, re.A)
    if not m or side not in ("N", "S", "E", "W"):
        return None
    minutes = scaled(m[2], 1_000_000, 60)
    if scaled(m[2], 1, 1) > 60:
        return None
    n = int(m[1]) * 1_000_000 + minutes
    return -n if side in ("S", "W") else n


def _nmea(text, device, good, bad):
    acc, rows = {}, []
    for i, line in enumerate(text.splitlines(), 1):
        line = line.strip()
        if not line:
            continue
        m = re.fullmatch(r"[$!]([A-Z]{2})([A-Z]{3}),([^*]*)(?:\*([0-9A-Fa-f]{2}))?", line)
        if not m:
            bad.append({"line": i, "why": "not_readable"})
            continue
        total = 0
        for ch in line[1:].split("*")[0].encode("utf-8"):
            total ^= ch
        if m[4] is None or int(m[4], 16) != total:
            bad.append({"line": i, "why": "checksum"})
            continue
        f = m[3].split(",")
        if m[2] == "GGA" and len(f) >= 8:
            a = scaled(f[7], REG["acc_m"]["a_hdop"])
            if a is not None and a >= 0:
                acc[f[0][:6]] = max(1, a)
        elif m[2] == "RMC":
            rows.append((i, f))
    for i, f in rows:
        if len(f) < 9 or not re.fullmatch(r"\d{6}(\.\d+)?", f[0], re.A) or not re.fullmatch(r"\d{6}", f[8], re.A):
            bad.append({"line": i, "why": "no_time"})
            continue
        t = day_s(2000 + int(f[8][4:6]), int(f[8][2:4]), int(f[8][:2]), int(f[0][:2]), int(f[0][2:4]), int(f[0][4:6]))
        lat, lon = _nmea_deg(f[2], f[3]), _nmea_deg(f[4], f[5])
        if t is None or lat is None or lon is None:
            bad.append({"line": i, "why": "no_time" if t is None else "no_place"})
            continue
        x = {"device": device, "seq": t, "t": t, "lat": lat, "lon": lon, "acc_m": acc.get(f[0][:6], REG["acc_m"]["default"])}
        v = speed(f[6], "knots") if f[6] else None
        if v is not None:
            x["speed_mms"] = v
        if f[1] != "A":
            x["suspect"] = True
        good.append(x)


def _dig(o, path):
    for k in path.split("."):
        if not isinstance(o, dict) or k not in o:
            return None
        o = o[k]
    return None if isinstance(o, (dict, list)) else o


def _query(text):
    out = {}
    for part in text.strip().lstrip("?").split("&"):
        k, _, v = part.partition("=")
        out[k] = v.replace("%3A", ":").replace("%2B", "+").replace("%20", " ")
    return out


def _csv_cells(line):
    return [c.strip().strip('"') for c in line.split(";" if line.count(";") > line.count(",") else ",")]


CSV_NAMES = {"lat": ("lat", "latitude"), "lon": ("lon", "lng", "long", "longitude"), "t": ("time", "timestamp", "date", "datetime"), "speed": ("speed", "speed_kmh"), "acc_m": ("accuracy", "accuracy_m")}


def read(source, device, text, how=None):
    """Everything one message or file holds: {"fixes": [...], "bad": [{"line", "why"}]}. `how` names the fields and units."""
    if source not in REG["sources"]:
        raise ValueError("unknown source")
    how, good, bad = how or {}, [], []

    def add(i, row, su, tu):
        x, why = fix(device, row, su, tu)
        if x:
            good.append(x)
        else:
            bad.append({"line": i, "why": why})
    if source == "nmea":
        _nmea(text, device, good, bad)
    elif source == "query":
        q = _query(text)
        ts = q.get("timestamp", "")
        h = scaled(q["hdop"], REG["acc_m"]["a_hdop"]) if q.get("hdop") else None
        add(1, {"lat": q.get("lat", ""), "lon": q.get("lon", ""), "t": ts, "speed": q.get("speed"), "acc_m": q.get("accuracy") or (None if h is None else str(h)), "good": q.get("valid", ""), "engine_on": q.get("ignition")},
            "knots", "iso" if "-" in ts else "ms" if len(ts) > 11 else "s")
    elif source == "fields":
        try:
            o = json.loads(text, parse_float=str, parse_int=str)
        except ValueError:
            return {"fixes": [], "bad": [{"line": 1, "why": "not_readable"}]}
        names, su, tu = how["names"], how.get("speed", "kmh"), how.get("time", "s")
        if su not in REG["speed_units"] or tu not in REG["time_units"] or any(k not in FIELDS for k in names):
            raise ValueError("unknown field or unit")
        for i, one in enumerate(o if isinstance(o, list) else [o], 1):
            row = {k: _dig(one, p) for k, p in names.items()}
            add(i, {k: v for k, v in row.items() if v is not None}, su, tu)
    elif source == "gpx":
        for i, m in enumerate(re.finditer(r"<trkpt\b([^>]*)>(.*?)</trkpt>", text, re.S), 1):
            a = dict(re.findall(r"\b(lat|lon)\s*=\s*[\"']([^\"']*)[\"']", m[1]))
            tm, h = re.search(r"<time>\s*([^<]*?)\s*</time>", m[2]), re.search(r"<hdop>\s*([^<]*?)\s*</hdop>", m[2])
            acc = scaled(h[1], REG["acc_m"]["a_hdop"]) if h else None
            add(i, {**a, "t": tm[1] if tm else "", "acc_m": None if acc is None else str(acc)}, "ms", "iso")
        if not good and not bad:
            bad.append({"line": 1, "why": "not_readable"})
    else:
        lines = [x for x in text.lstrip("\ufeff").splitlines() if x.strip()]
        head = [c.lower() for c in _csv_cells(lines[0])] if lines else []
        at = {k: next((head.index(n) for n in names if n in head), None) for k, names in CSV_NAMES.items()}
        if any(at[k] is None for k in ("lat", "lon", "t")):
            return {"fixes": [], "bad": [{"line": 1, "why": "not_readable"}]}
        for i, line in enumerate(lines[1:], 2):
            c = _csv_cells(line)
            row = {k: c[n] for k, n in at.items() if n is not None and n < len(c)}
            t = row.get("t", "")
            add(i, row, how.get("speed", "kmh"), "iso" if "-" in t else "ms" if len(t) > 11 else "s")
    if len(good) > REG["max_rows"]:
        return {"fixes": [], "bad": [{"line": 1, "why": "too_many"}]}
    return {"fixes": good, "bad": sorted(bad, key=lambda b: b["line"])}
