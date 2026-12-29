"""Backup power of a site (CCTV and GATE UPDATES, master blueprint 89.9: the battery behind recorders and gates, and power from the sun).
What the unit itself says is one reading; nothing is made up: a unit that says nothing is quiet, and a time nobody told is not known.
Python reference; ts/src/power.ts must agree on contract/vectors/power.v1.json (python3 tools/power_vectors.py). Rules: catalog/drivers.v1.json
power."""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "drivers.v1.json"), encoding="utf-8") as _f:
    RULES = json.load(_f)["power"]
SOURCES, STATES = tuple(RULES["sources"]), tuple(RULES["states"])


def problem(r):
    """Why a reading cannot be taken, or None: whole numbers only, a share from 0 to 100, a time not below 0."""
    whole = lambda v, top: v is None or (type(v) is int and 0 <= v <= top)
    return None if r.get("source") in SOURCES and type(r.get("t")) is int and whole(r.get("percent"), 100) and whole(r.get("minutes"), RULES["minutes_max"]) and all(type(r.get(k)) is bool for k in ("low", "worn")) else "reading"


def state(r, now):
    """none: no unit here. quiet: it said nothing for a while. low: on battery and nearly empty. battery. worn: the battery needs a new
    one while the power is on. fine."""
    if r is None:
        return "none"
    if now - r["t"] > RULES["silent_s"]:
        return "quiet"
    if r["source"] == "battery":
        return "low" if r["low"] or (r["percent"] is not None and r["percent"] <= RULES["low_percent"]) or (r["minutes"] is not None and r["minutes"] <= RULES["low_minutes"]) else "battery"
    return "worn" if r["worn"] else "fine"


def keep(site, r):
    """A site's newest reading in the cloud. An older one or one that cannot be right changes nothing; with the power back the next cut is told
    again."""
    if r is None or problem(r) or (site.get("power") and site["power"]["t"] > r["t"]):
        return
    site["power"] = dict(r)
    if r["source"] != "battery":
        site["power_told"] = False


def tell(site, now):
    """True once for each power cut, when the battery is nearly empty."""
    if site.get("power_told") or state(site.get("power"), now) != "low":
        return False
    site["power_told"] = True
    return True
