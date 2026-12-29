"""Checking in with one's own phone, only inside the area around the place of work (catalog/phone-clock.v1.json; build section 7).

What the positions say, worked on the location core in whole numbers; the port is ts/src/phoneclock.ts and
contract/vectors/phone-clock.v1.json holds both to the same answers (python3 tools/phone_clock_vectors.py after a change). A position
goes in and only a word comes out: nothing here keeps one."""
import json
import os

from core import location

R = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "phone-clock.v1.json"), encoding="utf-8"))


def says(area, fixes, now):
    """area {"lat", "lon", "radius_m"}; fixes [{"t", "lat", "lon", "acc_m", "mock"}] in micro-degrees and seconds. here only when the
    newest fixes_needed good ones all lie inside; outside only when every one of them is surely outside; everything else is not_sure."""
    if any(f.get("mock") for f in fixes):
        return "made_up"
    good = []
    for f in sorted(fixes, key=lambda x: x["t"]):
        if not (now - R["fix_age_s"] <= f["t"] <= now + R["clock_ahead_s"]) or not 0 <= f["acc_m"] <= R["accuracy_max_m"]:
            continue
        if good and f["t"] - good[-1]["t"] < R["fix_apart_s"]:
            continue
        good.append(f)
    good = good[-R["fixes_needed"]:]
    if len(good) < R["fixes_needed"]:
        return "not_sure"
    away = [(location.distance_m((area["lat"], area["lon"]), (f["lat"], f["lon"])), f["acc_m"]) for f in good]
    if all(d <= area["radius_m"] for d, _ in away):
        return "here"
    return "outside" if all(d - a > area["radius_m"] for d, a in away) else "not_sure"


def problems(r=R):
    out = []
    if r["radius_default_m"] not in r["radius_m"] or r["radius_m"] != sorted(set(r["radius_m"])) or r["radius_m"][0] < 50:
        out.append("radius")
    if r["fixes_needed"] < 3 or r["fix_apart_s"] * (r["fixes_needed"] - 1) >= r["fix_age_s"]:
        out.append("fixes")
    if not set(r["says"]) - {"here"} <= set(r["refuse"]):
        out.append("every answer but here is a refusal")
    return out
