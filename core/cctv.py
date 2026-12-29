"""LynkCCTV's rules (CCTV UPDATE, master blueprint section 89; catalog/cctv.v1.json): the parts every device must agree on.
Whole numbers only. Places in a picture are 0 to 10 000 from the top left corner, so a rule fits every camera and size.
ts/src/cctv.ts is the port; contract/vectors/cctv.v1.json holds the shared cases (`python3 tools/cctv_vectors.py` after a change)."""
import hashlib
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "cctv.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
DAY = 86_400


def _whole(*v):
    return all(isinstance(x, int) and not isinstance(x, bool) and x >= 0 for x in v)


def shape_problem(points):
    """Why an area drawn on a picture cannot be used, or None."""
    if len(points) < 3:
        return "points"
    if not all(len(p) == 2 and _whole(*p) and max(p) <= REG["frame"] for p in points):
        return "outside"
    area = sum(points[i - 1][0] * p[1] - p[0] * points[i - 1][1] for i, p in enumerate(points))
    return None if area else "flat"


def _side(a, b, p):
    return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])


def inside(points, p):
    """Is a place in the picture inside an area? Its edge counts as inside."""
    odd = False
    for i, b in enumerate(points):
        a = points[i - 1]
        s = _side(a, b, p)
        if s == 0 and min(a[0], b[0]) <= p[0] <= max(a[0], b[0]) and min(a[1], b[1]) <= p[1] <= max(a[1], b[1]):
            return True
        if (a[1] > p[1]) != (b[1] > p[1]) and (s > 0) == (b[1] > a[1]):
            odd = not odd
    return odd


def crossed(a, b, before, after):
    """Did something moving from one place to the next cross the line a to b? "in" from its left to its right as drawn, "out" back."""
    s0, s1 = _side(a, b, before), _side(a, b, after)
    if (s0 < 0) == (s1 < 0):
        return None
    e0, e1 = _side(before, after, a), _side(before, after, b)
    if (e0 < 0 and e1 < 0) or (e0 > 0 and e1 > 0):
        return None
    return "in" if s0 < 0 else "out"


def bytes_a_day(kbps, minutes, share_bp):
    """What a camera writes in a day: its stream, the minutes a day it records, and the share of them with something to record."""
    if not _whole(kbps, minutes, share_bp) or minutes > 1440 or share_bp > 10_000:
        raise ValueError("not_whole")
    return -(-kbps * 125 * minutes * 60 * share_bp // 10_000)


def days_on_disk(disk, daily):
    """Whole days that fit, or None when nothing is recorded."""
    return disk // daily if daily else None


def keep_days(site, country=None):
    """How long video is kept: what the site asks, never above the country's limit nor above the register's."""
    return min([site, REG["keep"]["days_max"]] + ([country] if country is not None else []))


def seal(key, before, camera, start, end, digest):
    """The seal of a piece of video, tied to the one before it."""
    return hashlib.sha256("|".join([key, before, camera, str(start), str(end), digest]).encode()).hexdigest()


def chain_break(key, pieces):
    """The first piece whose seal does not fit (changed, moved, or one before it taken out), or None."""
    before = ""
    for i, p in enumerate(pieces):
        if seal(key, before, p["camera"], p["start"], p["end"], p["digest"]) != p["seal"]:
            return i
        before = p["seal"]
    return None


def gaps(pieces, start, end):
    """The parts of a time with no video, from pieces in any order; breaks as short as join_s are not gaps."""
    out, at = [], start
    for a, b in sorted(pieces):
        if b <= at:
            continue
        if a >= end:
            break
        if a - at > REG["record"]["join_s"]:
            out.append([at, a])
        at = max(at, b)
    if end - at > REG["record"]["join_s"]:
        out.append([at, end])
    return out


def score(problems, cameras):
    """One number for a site, 100 when all is well: what each problem costs, shared over its cameras, never below 0."""
    if not cameras:
        return 100
    cost = REG["health"]["cost"]
    return max(0, 100 - -(-sum(cost[p] for p in problems) // cameras))


def live_plan(line_kbps, tiles):
    """How each open camera is shown on this line. tiles: [{"full", "small", "rank"}] in kilobits a second, rank 0 an alarm, 1 chosen, 2 the
    others. Returns [("full" | "small" | "still" | "off", seconds between stills or None)] in the same order."""
    L = REG["live"]
    if not _whole(line_kbps) or any(not _whole(t["full"], t["small"], t["rank"]) or t["small"] > t["full"] for t in tiles):
        raise ValueError("not_whole")
    room, least = line_kbps * L["share_bp"] // 10_000, -(-L["still_kbit"] // L["still_max_s"])
    order, out = sorted(range(len(tiles)), key=lambda i: tiles[i]["rank"]), ["still"] * len(tiles)
    if room < least * len(tiles):                        # not even stills for everybody: the first ones, the rest say they are off
        fit = room // least
        return [("still", L["still_max_s"]) if i in order[:fit] else ("off", None) for i in range(len(tiles))]
    room -= least * len(tiles)
    for i in order:
        if tiles[i]["small"] - least <= room:
            out[i], room = "small", room - (tiles[i]["small"] - least)
    for i in order:
        t = tiles[i]
        if t["rank"] < 2 and out[i] == "small" and t["full"] - t["small"] <= room:
            out[i], room = "full", room - (t["full"] - t["small"])
    n = out.count("still")
    every = min(L["still_max_s"], max(L["still_min_s"], -(-L["still_kbit"] * n // (room + least * n)))) if n else None
    return [(k, every if k == "still" else None) for k in out]
