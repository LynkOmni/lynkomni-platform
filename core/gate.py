"""LynkGate's prices and codes (GATE UPDATE, owner 2026-11-26; master blueprint section 90; rules in catalog/gate.v1.json).

This module is the reference; ts/src/gate.ts is the port and contract/vectors/gate.v1.json (tools/gate_vectors.py) proves they agree
to the last unit. Whole numbers only: money in minor units, weight in grams, distance in metres, time in seconds. Every price is
worked exactly and rounded once, half up."""
import hashlib
import hmac
import json
import os
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "gate.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
DAY = 86_400


def _whole(*v):
    return all(isinstance(x, int) and not isinstance(x, bool) and x >= 0 for x in v)


def half_up(num, den):
    """num / den rounded half up; both whole, num not below zero."""
    return (2 * num + den) // (2 * den)


# ---- parking -----------------------------------------------------------------------------------------------------------------
def parking_problem(t):
    """Why a parking price cannot be used, or None: steps grow in time and never get cheaper."""
    if not _whole(t["free_s"], t["block_s"], t["block"], t["day_max"]) or t["block_s"] <= 0 or not t["steps"]:
        return "price"
    last_s, last = 0, 0
    for s in t["steps"]:
        if not _whole(s["up_to_s"], s["price"]) or s["up_to_s"] <= last_s or s["price"] < last:
            return "steps"
        last_s, last = s["up_to_s"], s["price"]
    if last_s > DAY or t["day_max"] < last:
        return "day_max"
    return None


def _part(t, s):
    """The price of a stay of s seconds inside one 24 hours."""
    if s <= 0:
        return 0
    for x in t["steps"]:
        if s <= x["up_to_s"]:
            return min(x["price"], t["day_max"])
    last = t["steps"][-1]
    blocks = -((last["up_to_s"] - s) // t["block_s"])          # each started block
    return min(last["price"] + blocks * t["block"], t["day_max"])


def parking(t, came, left, given_s=0):
    """What a stay costs. Free when the driver leaves within the free minutes; a shop's minutes come off the end."""
    if not _whole(came, left, given_s) or left < came:
        raise ValueError("times")
    stay = left - came
    if stay <= t["free_s"]:
        return 0
    stay = max(0, stay - given_s)
    return (stay // DAY) * t["day_max"] + _part(t, stay % DAY)


# ---- tolls -------------------------------------------------------------------------------------------------------------------
def _band(bands, value, key):
    """The first band the value fits, else the last."""
    for b in bands:
        if b[key] is None or value <= b[key]:
            return b
    return bands[-1]


def local(t, offset_s):
    """The local weekday (Monday is 0) and the minute of the day."""
    x = t + offset_s
    return (x // DAY + 3) % 7, (x % DAY) // 60


def in_hours(h, t, offset_s):
    """Is this moment inside the hours? Hours that end before they start run past midnight and belong to the day they started."""
    d, m = local(t, offset_s)
    a, b = h["from_min"], h["to_min"]
    if a < b:
        return d in h["days"] and a <= m < b
    return (d in h["days"] and m >= a) or ((d - 1) % 7 in h["days"] and m < b)


def toll(t, x):
    """The price of one passage, with its parts, so a screen can show how it was worked.

    t: classes {class: flat}, per_km {class: price}, weight [{up_to_g, price}], times [{days, from_min, to_min, bp}],
       space [{used_bp, bp}], emission {class: bp}, max (or None), offset_s
    x: cls, t, metres, grams, used_bp, emission, discount_bp, exempt, trailer (a light vehicle pulling one; trailer_bp in t)"""
    if x.get("exempt"):
        return {"price": 0, "base": 0, "factors": [], "exempt": True}
    c = x["cls"]
    if c not in t["classes"]:
        raise ValueError("class")
    if not _whole(x["t"], x.get("metres", 0), x.get("grams", 0), x.get("used_bp", 0), x.get("discount_bp", 0)) or x.get("discount_bp", 0) > 10000:
        raise ValueError("not_whole")
    per_km = t.get("per_km", {}).get(c, 0)
    num = t["classes"][c] * 1000 + per_km * x.get("metres", 0)                       # in thousandths
    if t.get("weight"):
        num += _band(t["weight"], x.get("grams", 0), "up_to_g")["price"] * 1000
    factors = []
    if x.get("trailer") and t.get("trailer_bp") is not None:
        factors.append(["trailer", t["trailer_bp"]])
    for h in t.get("times", []):
        if in_hours(h, x["t"], t.get("offset_s", 0)):
            factors.append(["time", h["bp"]])
            break
    if t.get("space"):
        factors.append(["space", _band(t["space"], x.get("used_bp", 0), "used_bp")["bp"]])
    if t.get("emission"):
        factors.append(["emission", t["emission"].get(x.get("emission", "unknown"), t["emission"]["unknown"])])
    if x.get("discount_bp"):
        factors.append(["discount", 10000 - x["discount_bp"]])
    den, n = 1000, num
    for _, bp in factors:
        n, den = n * bp, den * 10000
    price = half_up(n, den)
    if t.get("max") is not None:
        price = min(price, t["max"])
    return {"price": price, "base": half_up(num, 1000), "factors": factors, "exempt": False}


def sort_vehicle(camera, sensor):
    """The kind of vehicle from the lane's camera and its own sensor, or why a person has to say.

    camera: None (no camera) or {cls, sure}; sensor: None or {axles, height_mm, length_mm, trailer_axles}"""
    r, trucks = REG["sorting"], ("truck_2", "truck_3", "truck_4", "truck_5")
    cam = camera["cls"] if camera and camera["sure"] >= r["sure"] else None
    out = lambda cls, trailer=False, why=None: {"cls": cls, "trailer": trailer, "why": why}
    if not sensor or not _whole(sensor["axles"], sensor["height_mm"], sensor["length_mm"], sensor.get("trailer_axles", 0)) or sensor["axles"] - sensor.get("trailer_axles", 0) < 1:
        return out(cam) if cam else out(None, why="class_unsure")
    if sensor["height_mm"] >= r["heavy_mm"]:
        counted = "truck_%d" % min(max(sensor["axles"], 2), r["axles_max"])
        if cam and cam != "bus" and cam not in trucks:
            return out(None, why="class_differs")
        if cam == "bus":
            return out("bus") if sensor["axles"] <= 3 else out(None, why="class_differs")
        return out(counted) if cam or camera is None or sensor["axles"] > 3 else out(None, why="class_unsure")
    if cam == "bus" or cam in trucks:
        return out(None, why="class_differs")
    size = "motorbike" if sensor["length_mm"] < r["motorbike_mm"] else "car" if sensor["length_mm"] <= r["car_mm"] else "van"
    return out(cam or size, sensor.get("trailer_axles", 0) > 0)


def zone_due(hours, seen, t, offset_s):
    """Is a zone's charge due for this entry? Once a local day, only within its hours. seen: earlier charged entries of this vehicle."""
    if not any(in_hours(h, t, offset_s) for h in hours):
        return False
    day = (t + offset_s) // DAY
    return all((s + offset_s) // DAY != day for s in seen)


# ---- sharing income -------------------------------------------------------------------------------------------------------------
def split(total, shares_bp):
    """Shares that add up to the total exactly: each is cut down, and what is left goes one by one to the largest remainders."""
    if not _whole(total, *shares_bp) or sum(shares_bp) != 10000:
        raise ValueError("shares")
    cut = [total * b // 10000 for b in shares_bp]
    rest = sorted(range(len(cut)), key=lambda i: (-(total * shares_bp[i] % 10000), i))
    for i in rest[: total - sum(cut)]:
        cut[i] += 1
    return cut


# ---- plates and passes ---------------------------------------------------------------------------------------------------------
def plate_norm(s):
    """ab-123 cd, AB 123CD and full-width letters are one plate: letters and digits only, capitals."""
    return "".join(ch for ch in unicodedata.normalize("NFKC", s).upper() if unicodedata.category(ch)[0] in "LN" or unicodedata.category(ch) in ("Mn", "Mc"))


def code(key, s):
    return hmac.new(key.encode(), s.encode(), hashlib.sha256).hexdigest()


def plate_code(key, s):
    p = plate_norm(s)
    return code(key, "plate|" + p) if p else None


def plate_near(key, s):
    """The codes of the plates a camera could have meant: up to swaps_max confused letters or digits changed, itself left out."""
    p, pairs = plate_norm(s), {}
    for a, b in REG["plate"]["confused"]:
        pairs[a], pairs[b] = b, a
    seen, level = {p}, [p]
    for _ in range(REG["plate"]["swaps_max"]):
        nxt = []
        for w in level:
            for i, ch in enumerate(w):
                if ch in pairs:
                    v = w[:i] + pairs[ch] + w[i + 1:]
                    if v not in seen:
                        seen.add(v)
                        nxt.append(v)
        level = nxt
    seen.discard(p)
    return sorted(code(key, "plate|" + v) for v in seen)


def pass_token(key, pid, start, end):
    """What a pass's QR holds: its number, its time and a seal made with the site's key, checked without the internet."""
    body = f"{REG['pass']['token']}.{pid}.{start}.{end}"
    return body + "." + code(key, "pass|" + body)[:32]


def pass_short(key, pid, start, end):
    """The same pass as eight digits, for a visitor or a host with a basic phone."""
    return str(int(code(key, f"short|{pid}|{start}|{end}")[:12], 16) % 100_000_000).zfill(8)


def pass_read(key, token):
    """The pass in a QR, or None when it was changed or belongs to another site."""
    p = token.split(".")
    if len(p) != 5 or p[0] != REG["pass"]["token"] or not (p[2].isascii() and p[2].isdigit() and p[3].isascii() and p[3].isdigit()):
        return None
    want = code(key, "pass|" + ".".join(p[:4]))[:32]
    return {"id": p[1], "from": int(p[2]), "until": int(p[3])} if hmac.compare_digest(want, p[4]) else None


def too_fast(metres, seconds):
    """Could one tag be at both gates? Straight-line metres and seconds between the two reads, against the highest speed."""
    return metres > 0 and metres * 3600 > REG["clone"]["max_kmh"] * 1000 * max(seconds, 0)
