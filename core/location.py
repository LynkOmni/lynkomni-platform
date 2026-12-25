"""The shared location core of LynkMotion, LynkTrace, LynkGuard and LynkSentry (LOCATION UPDATE, owner 2026-11-26; master
blueprint section 91; rules in catalog/location.v1.json).

This module is the reference; ts/src/location.ts is the port and contract/vectors/location.v1.json (tools/location_vectors.py)
proves they agree to the millimetre. Whole numbers only: a position is two whole micro-degrees, a distance whole metres or
millimetres, a speed whole millimetres a second. Every division cuts towards zero, so both languages give the same answer.

Nothing here stores anything: it decides what may be kept, who may see it, and what positions mean (distance, zones, trips,
silence). No function returns a position to a customer."""
import json
import os
from math import isqrt

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REG = json.load(open(os.path.join(ROOT, "catalog", "location.v1.json"), encoding="utf-8"))
KINDS = {k: v for k, v in REG["kinds"].items() if k != "rule"}
FULL = 360_000_000                       # a full turn in micro-degrees
ONE = 10 ** 15                           # fixed point: 1.0
PI = 3_141_592_653_589_793
A_MM = 6_378_137_000                     # WGS 84 equatorial radius
E2 = 6_694_379_990_141                   # WGS 84 first eccentricity squared
R_MM = 6_371_008_771                     # mean earth radius, for long distances
NEAR = 1_000_000                         # up to one degree the ellipsoid is used, beyond it the sphere


def _q(a, b):
    """Division cut towards zero (b is above zero), the same as BigInt division."""
    return a // b if a >= 0 else -((-a) // b)


def _whole(*v):
    return all(isinstance(x, int) and not isinstance(x, bool) for x in v)


def _half_up(mm):
    return (mm + 500) // 1000


# ---- distance -------------------------------------------------------------------------------------------------------------
def _rad(udeg):
    return _q(udeg * PI, 180_000_000)


def _sin(x):
    """Sine of an angle from 0 to a half turn, in fixed point."""
    if x > PI // 2:
        x = PI - x
    x2, term, out, n = _q(x * x, ONE), x, x, 1
    while term:
        term = -_q(_q(term * x2, ONE), (n + 1) * (n + 2))
        out += term
        n += 2
    return out


def _cos_lat(lat):
    return _sin(PI // 2 - _rad(abs(lat)))


def _asin(x):
    """Arc sine of 0 to 1 in fixed point."""
    if 2 * x * x > ONE * ONE:
        return PI // 2 - _asin(isqrt(max(0, ONE * ONE - x * x)))
    x2, power, out, n = _q(x * x, ONE), x, x, 1
    while power:
        power = _q(_q(power * x2, ONE) * n, n + 1)
        out += _q(power, n + 2)
        n += 2
    return out


def lon_diff(a, b):
    """From a to b the short way round, so the date line is an ordinary place."""
    d = (b - a) % FULL
    return d - FULL if d >= FULL // 2 else d


def distance_mm(a, b):
    """Millimetres over the ground between two places (lat, lon)."""
    dlat, dlon = abs(b[0] - a[0]), abs(lon_diff(a[1], b[1]))
    if dlat == 0 and dlon == 0:
        return 0
    if dlat <= NEAR and dlon <= NEAR:
        mid = _q(a[0] + b[0], 2)
        s = _sin(_rad(abs(mid)))
        w2 = ONE - _q(E2 * _q(s * s, ONE), ONE)
        n = _q(A_MM * ONE, isqrt(w2 * ONE))
        m = _q(n * (ONE - E2), w2)
        y = m * _rad(dlat)
        x = _q(n * _cos_lat(mid), 1) * _rad(dlon)
        x = _q(x, ONE)
        return _q(isqrt(x * x + y * y), ONE)
    sy, sx = _sin(_rad(dlat) // 2), _sin(_rad(dlon) // 2)
    h = _q(sy * sy, ONE) + _q(_q(_cos_lat(a[0]) * _cos_lat(b[0]), ONE) * _q(sx * sx, ONE), ONE)
    return _q(2 * R_MM * _asin(isqrt(min(h, ONE) * ONE)), ONE)


def distance_m(a, b):
    return _half_up(distance_mm(a, b))


# ---- what may be kept and who may see it ------------------------------------------------------------------------------------
def may_store(subject, owned=False, consent=False, on_shift=False, share_on=False):
    """"yes", or why a position of this subject is not kept."""
    how = REG["subjects"].get(subject, {}).get("store", "never")
    if how == "owned":
        return "yes" if owned else "not_owned"
    if how == "consent_and_shift":
        return "no_consent" if not consent else "yes" if on_shift else "off_shift"
    if how == "share_on":
        return "yes" if share_on else "share_off"
    return "never"


def may_see(viewer, subject, serving=False, share_on=False):
    """What this viewer gets: "position", "trip_share" or "nothing"."""
    v = REG["views"]
    if viewer in v["position"].get(subject, []):
        return "nothing" if viewer == "share_grantee" and not share_on else "position"
    if viewer in v["trip_share"].get(subject, []) and serving:
        return "trip_share"
    return "nothing"


def keep_days(plan_days, country_days=None):
    """The plan's days, never longer than the country allows (None: the country has set no limit)."""
    return plan_days if country_days is None else min(plan_days, country_days)


# ---- positions as they arrive ---------------------------------------------------------------------------------------------
def _point_ok(lat, lon):
    return _whole(lat, lon) and -90_000_000 <= lat <= 90_000_000 and -180_000_000 <= lon <= 180_000_000


def refuse(fix, now, keep_s):
    """Why a position is not kept at all, or None. fix: device, seq, t, lat, lon, acc_m, and speed_mms and suspect when known."""
    f = REG["fix"]
    if not _whole(fix.get("t"), fix.get("seq"), fix.get("lat"), fix.get("lon"), fix.get("acc_m")) or not (fix.get("speed_mms") is None or _whole(fix["speed_mms"])):
        return "not_whole_numbers"
    if not _point_ok(fix["lat"], fix["lon"]) or fix["acc_m"] < 0 or (fix.get("speed_mms") or 0) < 0:
        return "out_of_range"
    if fix["t"] > now + f["future_s"]:
        return "in_the_future"
    if fix["t"] < now - keep_s:
        return "too_old"
    return None


def _reachable(a, b, max_mms):
    """Whether b could be reached from a: the accuracy of both positions is allowed for."""
    slack = (a["acc_m"] + b["acc_m"]) * 1000
    return distance_mm((a["lat"], a["lon"]), (b["lat"], b["lon"])) <= max_mms * max(1, b["t"] - a["t"]) + slack


def join(fixes, kind, now, keep_s):
    """Positions from any device, in any order and with repeats (offline ones arrive late), put into one line of time.
    Returns the kept ones with "ok" or the reason they are uncertain, and the refused ones with their reason."""
    f, top = REG["fix"], KINDS[kind]["max_mms"]
    seen, good, refused = set(), [], []
    for x in fixes:
        why = refuse(x, now, keep_s)
        key = (x.get("device"), x.get("seq"))
        if why is None and key in seen:
            why = "repeated"
        if why:
            refused.append({"device": x.get("device"), "seq": x.get("seq"), "why": why})
            continue
        seen.add(key)
        good.append(x)
    good.sort(key=lambda x: (x["t"], x["device"], x["seq"]))
    out, last, away = [], None, []
    for x in good:
        if x["lat"] == 0 and x["lon"] == 0:
            state = "no_real_position"
        elif x.get("suspect"):
            state = "device_suspects"
        elif x["acc_m"] > f["poor_accuracy_m"]:
            state = "poor_accuracy"
        elif last is None or _reachable(last, x, top):
            state, away = "ok", []
        else:
            away = away + [x] if not away or _reachable(away[-1], x, top) else [x]
            state = "jump"
            if len(away) >= f["new_place_after"]:
                state, away = "ok", []
        out.append(dict(x, state=state))
        if state == "ok":
            last = x
    return {"kept": out, "refused": refused}


# ---- zones ------------------------------------------------------------------------------------------------------------------
def zone_problems(z):
    r, out = REG["zones"], []
    if z.get("shape") not in r["shapes"]:
        return ["shape"]
    if z["shape"] == "circle":
        if not _point_ok(z.get("lat"), z.get("lon")):
            out.append("place")
        if not _whole(z.get("radius_m")) or not r["circle_m"][0] <= z["radius_m"] <= r["circle_m"][1]:
            out.append("size")
        return out
    pts = z.get("points") or []
    lo, hi = r[z["shape"] + "_points"]
    if not lo <= len(pts) <= hi:
        out.append("points")
    if any(len(p) != 2 or not _point_ok(p[0], p[1]) for p in pts):
        return out + ["place"]
    if z["shape"] == "corridor":
        if not _whole(z.get("width_m")) or not r["corridor_width_m"][0] <= z["width_m"] <= r["corridor_width_m"][1]:
            out.append("size")
        if any(max(abs(q[0] - p[0]), abs(lon_diff(p[1], q[1]))) > r["corridor_leg_udeg"] for p, q in zip(pts, pts[1:])):
            out.append("leg_too_long")
    return out


def _in_polygon(p, pts):
    # Every corner and the place are taken from the first corner, the short way round, so a zone across the date line works and a place on the
    # other side of the world is never inside.
    here = lon_diff(pts[0][1], p[1])
    rel = [(q[0] - p[0], lon_diff(pts[0][1], q[1]) - here) for q in pts]
    inside = False
    for (y1, x1), (y2, x2) in zip(rel, rel[1:] + rel[:1]):
        cross = x1 * y2 - x2 * y1
        if cross == 0 and min(x1, x2) <= 0 <= max(x1, x2) and min(y1, y2) <= 0 <= max(y1, y2):
            return True
        if (y1 > 0) != (y2 > 0) and (cross > 0) == (y2 > y1):
            inside = not inside
    return inside


def off_line_mm(p, pts):
    """Millimetres from a place to the nearest point of a line (a planned route or a corridor)."""
    c, best = _cos_lat(p[0]), None
    rel = [(_q(lon_diff(p[1], q[1]) * c, ONE // 1000), (q[0] - p[0]) * 1000) for q in pts]      # thousandths of a micro-degree
    for (x1, y1), (x2, y2) in zip(rel, rel[1:]):
        dx, dy = x2 - x1, y2 - y1
        length = dx * dx + dy * dy
        t = 0 if length == 0 else min(length, max(0, -(x1 * dx + y1 * dy)))
        nx, ny = (x1, y1) if length == 0 else (x1 + _q(t * dx, length), y1 + _q(t * dy, length))
        d = isqrt(nx * nx + ny * ny)
        best = d if best is None else min(best, d)
    return _q(best * _q(R_MM * PI, 180_000_000), 1000 * ONE)


def in_zone(p, z):
    if z["shape"] == "circle":
        return distance_mm(p, (z["lat"], z["lon"])) <= z["radius_m"] * 1000
    if z["shape"] == "polygon":
        return _in_polygon(p, z["points"])
    return off_line_mm(p, z["points"]) <= z["width_m"] * 500        # the width is the whole width, half on each side


def zone_moves(kept, zone, max_stay_s=None):
    """What a unit did at a zone: entered, left, stayed_too_long. The first confirmed state is a start, not an entry."""
    r, state, since, told, out = REG["zones"], None, None, False, []
    seen, seen_t, times = None, None, 0
    for x in kept:
        if x["state"] != "ok" or x["acc_m"] > r["accuracy_m"]:
            continue
        here = in_zone((x["lat"], x["lon"]), zone)
        if here == seen:
            times += 1
        else:
            seen, seen_t, times = here, x["t"], 1
        if state != here and times >= r["confirm_fixes"]:
            if state is not None:
                out.append({"what": "entered" if here else "left", "t": seen_t})
            state, since, told = here, seen_t, False
        if state and here and max_stay_s is not None and not told and x["t"] - since > max_stay_s:
            out.append({"what": "stayed_too_long", "t": x["t"]})
            told = True
    return out


# ---- trips -----------------------------------------------------------------------------------------------------------------
def _speed(prev, x):
    if x.get("speed_mms") is not None:
        return x["speed_mms"]
    if prev is None:
        return 0
    d = distance_mm((prev["lat"], prev["lon"]), (x["lat"], x["lon"]))
    if d <= (prev["acc_m"] + x["acc_m"]) * 1000:          # no more than the positions' own error: standing still
        return 0
    return _q(d, max(1, x["t"] - prev["t"]))


def trips(kept, kind):
    """Trips from positions: start, end, metres, seconds, seconds stopped, stops, idling (engine on, standing), gaps, top speed."""
    r, move = REG["trips"], KINDS[kind]["move_mms"]
    out, trip, prev, first, run, anchor = [], None, None, None, 0, None

    def close(open_):
        t = trip["mark"]
        out.append({"start": trip["start"], "end": t["t"], "distance_m": _half_up(t["mm"]), "duration_s": t["t"] - trip["start"],
                    "stopped_s": t["stopped"], "stops": t["stops"], "idle_s": t["idle"], "gaps": t["gaps"], "top_mms": t["top"], "open": open_})

    for x in kept:
        if x["state"] != "ok":
            continue
        speed = _speed(prev, x)
        moving = speed >= move
        # Distance runs from one moving position to the next, so the small drift of a standing unit never adds up.
        step = distance_mm(anchor, (x["lat"], x["lon"])) if moving and anchor is not None else 0
        if trip is not None and x["t"] - trip["mark"]["t"] >= r["end_still_s"] and (not moving or trip["still"]):
            close(False)
            trip, first, run = None, None, 0
        if trip is None:
            if moving:
                run += 1
                if run == 1:
                    first = {"t": x["t"], "mm": 0, "top": speed}
                else:
                    first = dict(first, mm=first["mm"] + step, top=max(first["top"], speed))
                if run >= r["start_fixes"]:
                    mark = {"t": x["t"], "mm": first["mm"], "stopped": 0, "stops": 0, "idle": 0, "gaps": 0, "top": first["top"]}
                    trip = {"start": first["t"], "mark": mark, "mm": first["mm"], "gaps": 0, "idle": 0, "still": False}
            else:
                run, first = 0, None
        else:
            trip["mm"] += step
            gap = x["t"] - prev["t"] > r["gap_s"]
            trip["gaps"] += 1 if gap else 0
            if x.get("engine_on") and not moving and not gap:
                trip["idle"] += x["t"] - prev["t"]
            if moving:
                m = trip["mark"]
                pause = prev["t"] - m["t"] if trip["still"] else 0          # from the last moving position to the last still one
                stop = pause >= r["stop_s"]
                trip["mark"] = {"t": x["t"], "mm": trip["mm"], "stopped": m["stopped"] + (pause if stop else 0), "stops": m["stops"] + (1 if stop else 0),
                                "idle": trip["idle"], "gaps": trip["gaps"], "top": max(m["top"], speed)}
                trip["still"] = False
            else:
                trip["still"] = True
        if moving:
            anchor = (x["lat"], x["lon"])
        prev = x
    if trip is not None:
        close(True)
    return out


def idling(kept, kind):
    """Every time the engine ran while the unit stood still for at least a stop's length, inside a trip or after it."""
    r, move, out, start, prev = REG["trips"], KINDS[kind]["move_mms"], [], None, None
    for x in [k for k in kept if k["state"] == "ok"] + [None]:
        gap = x is not None and prev is not None and x["t"] - prev["t"] > r["gap_s"]
        on = x is not None and bool(x.get("engine_on")) and _speed(prev, x) < move
        if start is not None and (not on or gap):
            if prev["t"] - start >= r["stop_s"]:
                out.append({"start": start, "s": prev["t"] - start})
            start = None
        if on and start is None:
            start = x["t"]
        prev = x
    return out


# ---- how often, battery and silence -------------------------------------------------------------------------------------------
def report_every(tier, moving, battery=None, sos=False):
    """Seconds until the next report of a phone or tracker."""
    r, b = REG["report"], REG["battery"]
    if sos:
        return min(r["moving_s"].values())
    s = r["moving_s"][tier] if moving else r["still_s"]
    if battery is not None and battery <= b["warn_percent"][1]:
        return max(s, r["very_low_battery_s"])
    return s * r["low_battery_times"] if battery is not None and battery <= b["warn_percent"][0] else s


def battery_says(before, now):
    """What a new battery reading asks for: "warn_20", "warn_10", "last_message" or None. Each is said once on the way down."""
    b, was = REG["battery"], 101 if before is None else before
    for level, what in ((b["last_message_percent"], "last_message"), (b["warn_percent"][1], "warn_10"), (b["warn_percent"][0], "warn_20")):
        if now <= level:
            return what if level < was else None
    return None


def silence(last_t, every_s, now, last_battery=None):
    """"reporting", "battery" (it sent its last message) or "silent"."""
    b = REG["battery"]
    if now - last_t < max(b["silent_min_s"], b["silent_times"] * every_s):
        return "reporting"
    return "battery" if last_battery is not None and last_battery <= b["last_message_percent"] else "silent"
