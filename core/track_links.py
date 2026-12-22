"""Private tracking links and asking from the tracker (TRACKING UPDATE, blueprint 72.3 and 72.8; section 7 row 72.9). The rules live
only in catalog/track-links.v1.json: who a link is for, when it ends, what may be asked at which step and what a request says. The
TypeScript port is ts/src/tracklinks.ts and contract/vectors/track-links.v1.json proves both agree (`python3 tools/track_links_vectors.py`).
The cloud service is services/track_links.py."""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "track-links.v1.json"), encoding="utf-8") as f:
    LINKS = json.load(f)
DAY = 86400


def link_state(made, now, ended_at=None, stopped=False):
    """open, stopped or ended: a link ends a while after its item ends, and never lives longer than longest_days."""
    if stopped:
        return "stopped"
    ends = made + LINKS["link"]["longest_days"] * DAY
    if ended_at is not None:
        ends = min(ends, ended_at + LINKS["link"]["ends_after_end_days"] * DAY)
    return "open" if now < ends else "ended"


def allowed(action, settings):
    """Whether this business takes this request ({action: bool}; reporting a problem is always open)."""
    a = LINKS["actions"][action]
    return bool(a.get("always_on") or (settings or {}).get(action, a["default_on"]))


def why_not(action, kind, step, role, settings, online=True, waiting=()):
    """None when it may be asked now, otherwise the reason: unknown, role, not_taken, waiting, too_late or offline."""
    a = LINKS["actions"].get(action)
    if not a or kind not in a["kinds"]:
        return "unknown"
    if role not in a["roles"]:
        return "role"
    if not allowed(action, settings):
        return "not_taken"
    if action in waiting:
        return "waiting"
    steps = a["kinds"][kind]
    if steps != "any" and step not in steps:
        return "too_late"
    return None if online else "offline"


def offered(kind, step, role, settings, waiting=()):
    """The requests a page shows now, in the register's order (one already waiting stays listed, so its answer shows)."""
    return [a for a in LINKS["actions"] if why_not(a, kind, step, role, settings, True, waiting) in (None, "waiting")]


def choice_problem(action, choice):
    """What is wrong with what was chosen, or None. time: "1:morning" (days ahead, part of the day); point: the point's own reference;
    place: the typed place; reason: one of the reasons; sure: "yes"."""
    kind = LINKS["actions"][action]["input"]
    c = (choice or "").strip()
    if kind == "time":
        day, _, part = c.partition(":")
        return None if day in {str(d) for d in range(1, LINKS["days_ahead"] + 1)} and part in LINKS["day_parts"] else "choose_time"
    if kind == "reason":
        return None if c in LINKS["reasons"] else "choose_reason"
    if kind == "sure":
        return None if c == "yes" else "not_sure"
    if kind == "place" and len(c) > LINKS["place_max"]:
        return "too_long"
    return None if c else ("type_place" if kind == "place" else "choose_point")
