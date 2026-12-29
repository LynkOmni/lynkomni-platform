"""LynkOmni Lite's rules (LITE UPDATE, master blueprint section 96; catalog/lite.v1.json): when light mode is on and why.

The TypeScript side is ts/src/lite.ts; both must give the same answers (contract/vectors/lite.v1.json, python3 tools/lite_vectors.py
after a change). The facts are read on the device and never sent."""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "lite.v1.json"), encoding="utf-8") as _f:
    R = json.load(_f)
WEAK = R["weak"]


def weak(facts):
    """Why this device counts as weak (data, memory, network, storage), or None. A missing fact counts as fine."""
    mem, cores, free = facts.get("memory_gb"), facts.get("cores"), facts.get("storage_mb")
    found = {
        "data": facts.get("save_data") is True,
        "memory": mem <= WEAK["memory_gb_max"] if mem else bool(facts.get("touch") and cores and cores <= WEAK["touch_cores_max"]),
        "network": facts.get("network") in WEAK["networks"],
        "storage": free is not None and free < WEAK["storage_mb_min"],
    }
    return next((k for k in WEAK["order"] if found[k]), None)


def light_mode(facts, choice="auto"):
    """{on, why}: the person's own choice wins; otherwise a weak device switches it on by itself."""
    if choice in ("on", "off"):
        return {"on": choice == "on", "why": "choice"}
    why = weak(facts)
    return {"on": why is not None, "why": why or "fast"}


METER, MODULES = R["meter"], R["modules"]
MB = 1_000_000


def module_move(state, action, unsent=0):
    """(the service's state on this device, why not). A service with something not sent yet is never removed."""
    if action == "remove" and unsent > 0: return state, "unsent"
    to = MODULES["moves"].get(state, {}).get(action)
    return (to, None) if to else (state, "state")


def meter_add(kept, month, kind, size, wifi=False):
    """The month's data by kind after `size` more bytes; a new month starts again from nothing."""
    out = {k: v for k, v in kept["by"].items()} if kept and kept.get("month") == month else {}
    far = kept.get("wifi", 0) if kept and kept.get("month") == month else 0
    if kind in METER["kinds"] and isinstance(size, int) and size > 0:
        if wifi: far += size
        else: out[kind] = out.get(kind, 0) + size
    return {"month": month, "by": out, "wifi": far}


def meter_state(kept, month, limit_mb=0):
    """{used, limit, level}: fine, near (80% of the person's own limit) or reached. No limit is always fine."""
    used, limit = sum(kept["by"].values()) if kept and kept.get("month") == month else 0, limit_mb * MB
    level = "fine" if not limit else "reached" if used >= limit else "near" if used * 10_000 >= limit * METER["near_bp"] else "fine"
    return {"used": used, "limit": limit, "level": level}


def may_use_data(what, level, wifi=False):
    """Past the limit only messages the person chose and security and safety alerts use mobile data."""
    return wifi or level != "reached" or what in METER["past_limit"]


def light_day(day, line, home=True, started=None, said=None, light=False):
    """{state, started}: use less data today (NOTICE point 145). day: today where the person is (YYYY-MM-DD); line: wifi, mobile or None
    (the browser cannot say); home: whether the device stands in its own country's time (the browser cannot name roaming); started: the
    day the person switched it on; said: the day it was last offered; light: light mode is on already."""
    if started == day and line != "wifi":
        return {"state": "on", "started": day}
    offer = line == "mobile" and not home and not light and started != day and said != day
    return {"state": "offer" if offer else "none", "started": None}
