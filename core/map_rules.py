"""LynkMap's rules as the cloud needs them (MAP; catalog/map.v1.json). Pure functions on whole numbers; the device's own rules are
ts/src/mapnet.ts, maplive.ts and mapnames.ts, read from the same register, and tests/test_map_cloud.py runs the same cases by hand."""
import datetime
import json
import os
import re

from core import location as L

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "map.v1.json"), encoding="utf-8") as _f:
    MAP = json.load(_f)
DAY = 86400


def place_ok(at):
    return (isinstance(at, (list, tuple)) and len(at) == 2 and all(isinstance(x, int) and not isinstance(x, bool) for x in at)
            and abs(at[0]) <= 90_000_000 and abs(at[1]) <= 180_000_000)


def flow(passes, now):
    """Speeds now from [{road, by, t, mms}]: the middle speed of each road from enough different vehicles in the last minutes, each counted
    once by its newest pass; nothing at all from too few (the same rule as ts/src/maptraffic.ts mpFlow)."""
    R, per = MAP["learn"], {}
    for p in passes:
        if p["t"] <= now and now - p["t"] < R["speed_window_s"]:
            was = per.setdefault(p["road"], {}).get(p["by"])
            if was is None or was["t"] < p["t"]:
                per[p["road"]][p["by"]] = p
    out = {}
    for road, by in per.items():
        if len(by) >= R["min_vehicles"]:
            v = sorted(p["mms"] for p in by.values())
            out[road] = {"mms": v[len(v) // 2], "vehicles": len(by), "age_s": now - max(p["t"] for p in by.values())}
    return out


def exact(trips):
    """How often arrival times were right, from [{by, planned_s, took_s}]: {within, trips}, or None from too few trips or people."""
    R = MAP["exact"]
    if len(trips) < R["min_trips"] or len({t["by"] for t in trips}) < R["min_people"]:
        return None
    return {"within": sum(abs(t["took_s"] - t["planned_s"]) * 10_000 <= R["within_bp"] * t["planned_s"] for t in trips), "trips": len(trips)}


def road_news(raw, now):
    """The road reports that still count: [{road, kind, t, by, gone, checker}] -> [{road, kind, t, state: warns|stands, age_s}].
    One person warns; two different people, or a checker, make it stand; two saying it is gone end it; each kind fades by its age."""
    rep, by = MAP["reports"], {}
    for r in raw:
        if r["kind"] in rep["kinds"] and r["t"] <= now and now - r["t"] < rep["kinds"][r["kind"]]["live_s"]:
            by.setdefault((r["road"], r["kind"]), []).append(r)
    out = []
    for (road, kind), rs in sorted(by.items()):
        said = [r for r in rs if not r.get("gone")]
        if not said:
            continue
        last = max(r["t"] for r in said)
        gone = {r["by"] for r in rs if r.get("gone") and r["t"] >= last}
        if len(gone) >= rep["gone_after"] or any(r.get("gone") and r.get("checker") and r["t"] >= last for r in rs):
            continue
        stands = len({r["by"] for r in said}) >= rep["blocks_after"] or any(r.get("checker") for r in said)
        out.append({"road": road, "kind": kind, "t": last, "state": "stands" if stands else "warns", "age_s": now - last})
    return out


def name_step(kind, source, people, checks, said_at, now):
    """What happens to a proposed name: live, checking (a person must look), waiting (more people or quiet days) or refused.
    people: how many different people said the same within agree_window_s; checks: who checked it, never the one who said it."""
    n = MAP["names"]
    need = n["rules"].get(kind, {}).get(source)
    if need is None:
        return "refused"
    if source == "person" and people >= n["agree_people"]:
        return "live" if need == 0 or len(set(checks)) >= need else "checking"
    if len(set(checks)) >= max(1, need):
        return "live"
    if need > 0:
        return "checking"
    if source == "person":
        return "waiting"
    if source == "open_map":
        return "live" if now - said_at >= n["settle_s"] else "waiting"
    return "live"


def may(role, right):
    return role in MAP["roles"][right]


def share_seconds_ok(seconds):
    return isinstance(seconds, int) and 60 <= seconds <= MAP["live_share"]["max_s"]


def area_due(saved_at, now, wifi, charging):
    """An offline area is refreshed after stale_days, only on Wi-Fi and while charging."""
    return bool(wifi and charging and now - saved_at >= MAP["offline"]["stale_days"] * DAY)


def area_problems(x):
    """What is wrong with a business's own area: its name, what it is for, its shape and, for a delivery area only, its whole price and currency."""
    cur, minor = x.get("currency"), x.get("price_minor")
    out = [] if isinstance(x.get("name"), str) and x["name"].strip() and len(x["name"].strip()) <= MAP["places"]["name_max"] else ["name"]
    if x.get("kind") not in MAP["areas"]["kinds"]:
        out.append("kind")
    lo, hi = MAP["areas"]["points"]
    pts = x.get("points") or []
    if not lo <= len(pts) <= hi or L.zone_problems({"shape": "polygon", "points": pts}) or area_crosses(pts):
        out.append("points")
    priced = isinstance(minor, int) and not isinstance(minor, bool) and minor >= 0 and isinstance(cur, str) and len(cur) == 3 and cur.isascii() and cur.isalpha() and cur.isupper()
    if (x.get("kind") == "delivery") != priced or (not priced and (minor is not None or cur is not None)):
        out.append("price")
    return out


def area_crosses(pts):
    """True when the edge of an area crosses itself, or has no size: then nobody can say what is inside."""
    if len(pts) < 3 or not all(place_ok(p) for p in pts):
        return True
    o = pts[0]
    rel = [(p[0] - o[0], L.lon_diff(o[1], p[1])) for p in pts]
    turn = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    side = lambda n: (n > 0) - (n < 0)
    n, edges = len(rel), [(rel[i], rel[(i + 1) % len(rel)]) for i in range(len(rel))]
    if sum(a[0] * b[1] - b[0] * a[1] for a, b in edges) == 0:
        return True
    for i in range(n):
        for j in range(i + 1, n):
            if j == i + 1 or (i == 0 and j == n - 1):
                continue
            (a, b), (c, d) = edges[i], edges[j]
            if side(turn(a, b, c)) * side(turn(a, b, d)) <= 0 and side(turn(c, d, a)) * side(turn(c, d, b)) <= 0:
                return True
    return False


def area_for(areas, at, currency=None):
    """The one area that counts for a door: a no-go area wins, then the cheaper delivery area in this currency; None outside. areas:
    [{id, kind, points, price_minor, currency, state}]. The same rule as ts/src/maplive.ts deliverTo."""
    here = [a for a in areas if a.get("state", "on") == "on" and L.in_zone(at, {"shape": "polygon", "points": a["points"]})]
    no = [a for a in here if a["kind"] == "no_go"]
    if no:
        return min(no, key=lambda a: a["id"])
    d = [a for a in here if a["kind"] == "delivery" and currency in (None, a["currency"])]
    return min(d, key=lambda a: (a["price_minor"], a["id"])) if d and len({a["currency"] for a in d}) == 1 else None


# ---- a promise with a remedy (MAP 55): what a customer gets when a delivery is late; the same rules as ts/src/mapremedy.ts
def month(t):
    return datetime.datetime.fromtimestamp(t, datetime.timezone.utc).strftime("%Y-%m")


def remedies_due(rules, offers, case, now):
    """What is offered now for one delivery. A message and another time follow the forecast; a credit only a delivery that really came late,
    the highest rule reached, once for a delivery and never past the month's most. A promise keeps the rules of the day it was made."""
    late = (case["arrived"] if case.get("arrived") is not None else case.get("expected") or 0) - case["promised_to"]
    if case.get("by_customer") or late <= 0: return []
    here = [r for r in rules if r["start"] is not None and r["start"] <= case["made"] and (r["stop"] is None or r["stop"] > case["made"]) and late >= r["late_min"] * 60]
    had = lambda r: any(o["order"] == case["order"] and (o["kind"] == "credit" if r["kind"] == "credit" else o["rule"] == r["rule"]) for o in offers)
    if case.get("arrived") is None: pick = [r for r in here if r["kind"] != "credit" and not had(r)]
    else:
        pick = sorted((r for r in here if r["kind"] == "credit"), key=lambda r: -r["late_min"])[:1]
        given = lambda c: sum(o["minor"] for o in offers if o["kind"] == "credit" and o["currency"] == c and month(o["t"]) == month(now))
        pick = [r for r in pick if not had(r) and given(r["currency"]) + r["minor"] <= r["most"]]
    return [{"order": case["order"], "rule": r["rule"], "kind": r["kind"], "late_s": late, "minor": r["minor"], "currency": r["currency"], "t": now} for r in pick]


# ---- local life (MAP 45): busy times told by people who know a place; the same rules as ts/src/maplocal.ts
def busy_problem(kind, name, weekdays, date, month_day, start, end):
    """None when it can be true, otherwise what is wrong: kind, name, days or times."""
    B = MAP["busy"]; whole = lambda x, lo, hi: type(x) is int and lo <= x <= hi
    if kind not in B["kinds"]: return "kind"
    if not (name or "").strip() or len(name.strip()) > B["name_max"]: return "name"
    if kind == "payday": return None if whole(month_day, *B["month_days"]) else "days"
    if kind == "match":
        try: datetime.date.fromisoformat(date or "")
        except ValueError: return "days"
    elif not weekdays or not all(whole(d, 1, 7) for d in weekdays): return "days"
    return None if whole(start, 0, 1439) and whole(end, 1, 1440) and 0 < end - start <= B["most_min"] else "times"


# ---- what a litre costs at a filling station, told by people who were there
def fuel_price(told, fuel, currency, now):
    """What a litre costs at one station: told is a list of {"fuel", "minor", "currency", "t", "by"}. None while too few people say so. The same rule as ts/src/mapfuel.ts."""
    F, last = MAP["fuel_price"], {}
    for x in sorted(told, key=lambda x: (x["t"], x["minor"])):
        if x["fuel"] == fuel and x["currency"] == currency and now - F["keep_s"] < x["t"] <= now and type(x["minor"]) is int and 0 < x["minor"] <= F["most_minor"]: last[x["by"]] = x
    mid = lambda k: sorted(x["minor"] for x in k)[(len(k) - 1) // 2]
    if len(last) < F["people"]: return None
    m = mid(list(last.values())); near = [x for x in last.values() if abs(x["minor"] - m) * 10_000 <= m * F["far_bp"]]
    return None if len(near) < F["people"] else {"minor": mid(near), "people": len(near), "t": max(x["t"] for x in near)}


# ---- the organisation's map on its own website: the same rule as ts/src/mapown.ts
def site_host(text):
    """'https://www.Safi.co.ke/shop' -> 'www.safi.co.ke', or None when it is not a public site's name."""
    t = (text or "").strip().lower()
    m = re.fullmatch(r"(?:https?://)?([^/?#:@\\\s]+)(?:[/?#].*)?", t)
    if not m: return None
    try: h = m[1].rstrip(".").encode("idna").decode("ascii")
    except UnicodeError: return None
    labels = h.split(".")
    if len(h) > 253 or len(labels) < 2 or not all(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", x) for x in labels): return None
    if not re.search(r"[a-z]", labels[-1]) or labels[-1] in ("localhost", "local", "internal", "test", "example", "invalid", "onion"): return None
    return h
