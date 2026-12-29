"""Finding a lost thing through phones of people who chose to help (LynkGuard, section 7B; rules in catalog/protection.v1.json finder).
Pure rules, with the TypeScript port in ts/src/finder.ts (`python3 tools/finder_vectors.py` after a change). The locking of the place
is in services/finder.py. Times are UTC seconds, places whole micro-degrees, distances whole metres."""
import json
import os

from core import location as L
from core.move_automations import RULES as MOVE

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "protection.v1.json"), encoding="utf-8") as _f:
    RULES = json.load(_f)["finder"]


def period(t, apart):
    """Which number the tag calls out now. The two kinds never share one: near its owner it changes often, away from them once a day."""
    return f"{'a' if apart else 'n'}{t // RULES['apart_s' if apart else 'near_s']}"


def periods(since, now):
    """Every number of a lost thing's tag from when it was marked as lost, newest first, at most the days that are kept."""
    first = max(since, now - RULES["keep_days"] * 86_400) // RULES["apart_s"]
    return [f"a{n}" for n in range(now // RULES["apart_s"], first - 1, -1)]


def helps(on, apart, follows, fix, battery, private, now):
    """Whether this phone sends what it heard: "yes", or the first reason why not. `fix` is the phone's own position or None;
    `private` is [{"lat", "lon", "m"}], the places its person marked as their own."""
    if not on:
        return "off"
    if not apart:
        return "with_its_owner"
    if follows:
        return "travels_with_me"                       # it warns its own person instead, and never tells anyone where they are
    if battery is not None and battery < RULES["battery_min"]:
        return "battery"
    if fix is None or fix["acc_m"] > RULES["acc_max_m"] or not 0 <= now - fix["t"] <= 60:
        return "no_position"
    if any(L.distance_m((fix["lat"], fix["lon"]), (p["lat"], p["lon"])) <= p["m"] + fix["acc_m"] for p in private):
        return "own_place"
    return "yes"


def goes_along(had, fix):
    """What a phone remembers of one tag that is away from its owner, for itself only: since when, the last place that counted and how many
    places. `had` is what it remembered, or None. Gives (what to remember now, "still", "moves" or "travels")."""
    r = MOVE["tag"]
    now = {"since": fix["t"], "t": fix["t"], "lat": fix["lat"], "lon": fix["lon"], "places": 1}
    if had is not None and 0 <= fix["t"] - had["t"] <= RULES["old_s"]:
        far = L.distance_m((had["lat"], had["lon"]), (fix["lat"], fix["lon"])) >= r["min_apart_m"]
        now = {**now, "since": had["since"], "places": had["places"] + 1} if far else {**had, "t": fix["t"]}
    long_ = now["t"] - now["since"] >= r["min_s"]
    return now, "travels" if now["places"] >= r["min_places"] and long_ else "moves" if now["places"] > 1 else "still"


def private_ok(m):
    lo, hi = RULES["private_m"]
    return isinstance(m, int) and not isinstance(m, bool) and lo <= m <= hi


def queue(waiting, now):
    """What a phone with no internet still keeps: nothing older than a day, and the newest when there are too many."""
    fresh = sorted((w for w in waiting if 0 <= now - w["t"] <= RULES["old_s"]), key=lambda w: (w["t"], w["id"]))
    return fresh[-RULES["queue_max"]:]


def places(found, now):
    """What the owner sees: the places in order, newest first; sightings close to one another and in a row are one place with its first and
    last time. A sighting from the future or without sense is left out."""
    out = []
    for x in sorted((f for f in found if f["t"] <= now and abs(f["lat"]) <= 90_000_000 and abs(f["lon"]) <= 180_000_000 and 0 <= f["acc_m"] <= RULES["acc_max_m"]), key=lambda f: (f["t"], f["lat"], f["lon"])):
        if out and L.distance_m((out[-1]["lat"], out[-1]["lon"]), (x["lat"], x["lon"])) <= RULES["same_place_m"]:
            out[-1]["until"], out[-1]["times"] = x["t"], out[-1]["times"] + 1
            if x["acc_m"] < out[-1]["acc_m"]:
                out[-1].update(lat=x["lat"], lon=x["lon"], acc_m=x["acc_m"])
        else:
            out.append({"lat": x["lat"], "lon": x["lon"], "acc_m": x["acc_m"], "since": x["t"], "until": x["t"], "times": 1})
    return out[::-1]
