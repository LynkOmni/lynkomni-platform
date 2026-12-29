"""LynkSupport's routing: right person, first time (SUPPORT, owner locked 2026-12-25). The rules live only in catalog/support.v1.json
(desks and "routing"); this is the reference and ts/src/supportroute.ts must agree (contract/vectors/support-route.v1.json, written by
tools/support_route_vectors.py). A ticket is offered only to someone who has the skill and the right to solve its issue."""
import json
import os

from core import bizcal

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "support.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
R = REG["routing"]
ISSUES = {i["id"]: i for i in R["issues"]}
FAMILY = {s: f for f, services in R["families"].items() for s in services}
_ZONES = {z: region for region, zones in R["regions"]["zones"].items() for z in zones}


def region_of_zone(tz):
    """The region of a time zone name; None when the register does not know it."""
    return _ZONES.get(tz) or R["regions"]["areas"].get(tz.split("/")[0])


def region(code):
    from core import regions
    return region_of_zone(regions.country(code)["tz"]) if code else None


def desk(topic, side="internal", asks="person", service=""):
    """A fast topic or a complaint goes to its own desk; then who asks, the Storefront side, a service with its own desk, the topic."""
    desks = REG["desks"]
    by_topic = next(d["id"] for d in desks if topic in d["topics"])
    if topic in REG["fast_topics"] or topic == "complaint":
        return by_topic
    for d in desks:
        if d.get("asks") == asks:
            return d["id"]
    if side == "external":
        return next(d["id"] for d in desks if d.get("side") == "external")
    if topic in ("general", "technical"):
        for d in desks:
            if service in d.get("services", []):
                return d["id"]
    return by_topic


def needs(topic, service="", issue=None):
    """What a helper must have: the issue's skill, else the topic's, else the service family's (or the topic's own name), and a right."""
    i = ISSUES.get(issue) if issue else None
    skill = (i or {}).get("skill") or R["topic_skill"][topic] or FAMILY.get(service) or topic
    return {"skill": skill, "right": (i or {}).get("right")}


def shop_first(topic, side="internal", asks="person", asked=None, at=0):
    """A buyer's order is the shop's first. "shop": ask it now; "wait": it still has time, until the minute given; "ours": LynkOmni helps. asked and at are minutes since 1970."""
    x = R["shop_first"]
    if topic != x["topic"] or side != x["side"] or asks != x["asks"]: return ("ours", None)
    if asked is None: return ("shop", None)
    until = asked + x["days"] * 1440; return ("wait", until) if at < until else ("ours", None)


def free_times(cal, at, who, taken=(), busy=()):
    """The minutes a person can choose for a talk: inside the opening hours of the next days, far enough ahead, and with at least one of
    `who` free. taken: talks already chosen, {"who", "at"}; busy: what else they have, {"who", "from", "to"} (LynkBooking's own bookings)."""
    x, out = R["choose_time"], []; n = x["minutes"]; first = (at + cal["offset"]) // 1440
    for d in range(first, first + x["days"] + 1):
        for m in range(cal["open"], cal["close"] - n + 1, x["step"]):
            t = d * 1440 + m - cal["offset"]
            if t >= at + x["ahead_minutes"] and bizcal.minutes(cal, t, t + n) == n and any(free_at(w, t, taken, busy) for w in who): out.append(t)
    return out


def free_at(who, t, taken=(), busy=()):
    n = R["choose_time"]["minutes"]
    return not any(b["who"] == who and abs(b["at"] - t) < n for b in taken) and not any(b["who"] == who and b["from"] < t + n and b["to"] > t for b in busy)


def can_solve(t, h):
    """Skill and right, and none of the people a ticket is closed to. A helper without a skill list knows their own desk's issues."""
    if h["id"] in t.get("about", ()) or t["account"] == h["id"] or t["account"] in h.get("knows", ()):
        return False
    if t.get("fresh") and t["fresh"] not in h.get("refreshed", ()):
        return False                                                    # a new or changed issue goes only to someone who practised it
    skills = h.get("skills")
    if (h["desk"] != t["desk"]) if skills is None else (t["skill"] not in skills):
        return False
    return not t.get("right") or h.get("rights") is None or t["right"] in h["rights"]


def choose(t, helpers):
    """The helper and the step that found them, or (None, "lead"). t: account, desk, skill, right, country, region, lang, hard, before,
    about. Helpers: only those who are on, with room, whose shift does not end too soon."""
    ok = [h for h in helpers if can_solve(t, h)]
    if not ok:
        return None, "lead"
    for h in ok:
        if h["id"] == t.get("before"):
            return h["id"], "same_helper"
    speak = [h for h in ok if t["lang"] in h["langs"]]
    for step, some in (("country", [h for h in speak if h.get("country") and h["country"] == t["country"]]),
                       ("region", [h for h in speak if h.get("region") and h["region"] == t.get("region")]),
                       ("any_country", speak), ("translation", ok)):
        if some:
            hard = 1 if t.get("hard") else 0
            return min(some, key=lambda h: (h["load"], hard * h.get("hard", 0), -h.get("wins_bp", 0), h["last"], h["id"]))["id"], step
    return None, "lead"


def order_key(t):
    """The order inside a line: urgent, a promise about to be missed (soonest first), support level, how much it stops the person, first."""
    stops = R["stops"]
    return (0 if t["fast"] else 1, 0 if t["risk"] else 1, t["promise"] if t["risk"] else 0, -REG["levels"].index(t["level"]),
            stops.index(t.get("stops") or "question"), t["asked"], t["n"])
