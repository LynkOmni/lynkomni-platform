#!/usr/bin/env python3
"""LynkSupport register (build section 6): checks catalog/support.v1.json and writes it into ts/src/support.generated.ts.

    python3 tools/support_register.py            writes the TypeScript copy
    python3 tools/support_register.py --check    fails when the copy is stale or the register is broken"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
SRC = os.path.join(ROOT, "catalog", "support.v1.json")
TS = os.path.join(ROOT, "ts", "src", "support.generated.ts")


def whole(v):
    return isinstance(v, int) and not isinstance(v, bool) and v > 0


def problems(r):
    from services import billing
    from services.support import FORBIDDEN_ACTIONS
    with open(os.path.join(ROOT, "catalog", "chat.v1.json"), encoding="utf-8") as f:
        chat = json.load(f)["routing"]["support"]
    out = []
    if tuple(r["levels"]) != tuple(billing.SUPPORT_LEVELS) or set(r["targets"]) != set(r["levels"]):
        out.append("the levels and their targets are billing's support levels")
    for kind in ("reply", "resolve"):
        v = [r["targets"][x][kind] for x in r["levels"] if x in r["targets"]]
        if not all(whole(x) for x in v) or v != sorted(v, reverse=True) or len(set(v)) != len(v):
            out.append(f"a higher level always has a shorter {kind} target, in whole minutes")
    if r["fast_targets"]["reply"] >= min(t["reply"] for t in r["targets"].values()):
        out.append("the fast lane is answered before every level")
    if set(r["fast_topics"]) != set(chat["fast_lane"]["topics"]):
        out.append("the fast topics are the chat register's fast lane")
    with open(os.path.join(ROOT, "catalog", "leaders.v1.json"), encoding="utf-8") as f:
        known = set(billing.SERVICES) | {e["id"] for e in json.load(f)["entries"]}
    desks = {d["id"]: d for d in r["desks"]}
    if len(desks) != len(r["desks"]) or any(d["calendar"] not in r["calendars"] for d in r["desks"]):
        out.append("every desk has its own id and a calendar of the register")
    for t in r["topics"]:
        homes = [d for d in r["desks"] if t in d["topics"]]
        if len(homes) != 1:
            out.append(f"topic {t} has exactly one desk")
        elif t in r["fast_topics"] and (homes[0]["calendar"] != "always" or not homes[0].get("restricted") or homes[0]["id"] != chat["fast_lane"]["desk"][t]):
            out.append(f"fast topic {t} goes to its own always-open, restricted desk")
    for d in r["desks"]:
        for s in d.get("services", []):
            if s not in known and s not in r["planned_services"]:
                out.append(f"desk {d['id']} names a service that does not exist: {s}")
        if d.get("asks") and d["asks"] not in r["asks"]:
            out.append(f"desk {d['id']} names who asks from the register")
    if r["assignment"]["max_open"] != chat["max_open_per_helper"]:
        out.append("the most open conversations per helper is the chat register's")
    if set(r["tracker"]) != set(r["steps"]) or not set(r["tracker"].values()) <= {"received", "in_progress", "waiting_for_you", "resolved"}:
        out.append("every step has its tracker step")
    if r["wait"]["min_waits"] < 5 or not 0 < r["wait"]["low_pct"] < r["wait"]["high_pct"] < 100:
        out.append("a waiting range needs at least 5 real waits")
    if not {"payment", "cash_count", "signature", "pin", "password", "code", "card_details", "vote"} <= set(r["screen"]["never"]):
        out.append("protected screens are never viewed")
    if set(r["never"]) != set(FORBIDDEN_ACTIONS):
        out.append("what support can never do is services/support.py FORBIDDEN_ACTIONS")
    if r["screen"]["max_minutes"] > max(r["consent"]["minutes"]) or not all(whole(x) for x in r["consent"]["minutes"]) or max(r["consent"]["minutes"]) > 1440:
        out.append("a consent ends within a day")
    a = r["automations"]
    with open(os.path.join(ROOT, "catalog", "automations.v1.json"), encoding="utf-8") as f:
        mine = {x["id"]: x for x in json.load(f)["automations"] if x["id"] in a["list"]}
    if set(mine) != set(a["list"]) or any(x["build_section"] != 6 for x in mine.values()):
        out.append("every support automation is in catalog/automations.v1.json for section 6")
    if any(t in r["fast_topics"] or t not in r["topics"] for t in a["triage"]["topic_by_article"].values()):
        out.append("sorting never moves a request into the fast lane")
    if a["rating"]["hide_below"] != 5 or a["rating"]["rest_days"] < 30 or not whole(a["email"]["per_sender_a_day"]):
        out.append("a rating is asked at most once in 30 days and totals under 5 are hidden")
    d = r["desk_team"]
    closed = {x["id"] for x in r["desks"] if x.get("restricted")}
    if any(k not in desks or k in closed or k in v or not set(v) <= set(desks) - closed for k, v in d["overflow"].items()):
        out.append("a desk's overflow names other desks, never a restricted one")
    if not all(whole(x) for x in (d["accept_minutes"], *d["no_owner_minutes"].values(), d["hard"]["days"], *d["forecast"].values())) or d["forecast"]["min_weeks"] < 2 or d["forecast"]["full_bp"] > 10000:
        out.append("the desk's times and forecast are whole, and a forecast needs at least two weeks")
    if d["no_owner_minutes"]["fast"] >= r["fast_targets"]["reply"] or not set(d["hard"]["levels"]) <= set(r["levels"]):
        out.append("the alarm rings before the fast lane's promise is broken")
    out += routing_problems(r, desks, known)
    for f in r["diagnostics"]["fields"]:
        if any(w in f for w in ("name", "phone", "email", "position", "text")):
            out.append(f"diagnostics never carry {f}")
    return out


def routing_problems(r, desks, known):
    """Right person, first time: every service has a route, every issue one owner desk and a skill, every place a region."""
    q, out = r["routing"], []
    routed = [s for v in q["families"].values() for s in v]
    if len(routed) != len(set(routed)):
        out.append("a service has one route")
    missing = known - set(routed)
    if missing:
        out.append(f"services without a route: {sorted(missing)}")
    if set(routed) - known - set(r["planned_services"]):
        out.append(f"routes for services that do not exist: {sorted(set(routed) - known - set(r['planned_services']))}")
    if set(q["topic_skill"]) != set(r["topics"]):
        out.append("every topic says which skill it needs, or leaves it to the service")
    ids = [i["id"] for i in q["issues"]]
    if len(ids) != len(set(ids)) or any(i["topic"] not in r["topics"] for i in q["issues"]):
        out.append("every issue has its own id and a topic of the register")
    if {i["topic"] for i in q["issues"]} != set(r["topics"]):
        out.append("every topic has at least one known issue")
    if any(i.get("service") and i["service"] not in routed for i in q["issues"]):
        out.append("an issue names a routed service")
    if q["passes"] != 1:
        out.append("a ticket is passed on at most once")
    if not set(r["fast_topics"]) | {"complaint", "payments"} <= set(q["idle"]["never"]) or q["idle"]["remind_days"] != sorted(q["idle"]["remind_days"]) or q["idle"]["solve_days"] <= q["idle"]["remind_days"][-1]:
        out.append("money, complaints and urgent tickets are never closed for silence, and reminders come first")
    if not desks.get("complaints", {}).get("restricted"):
        out.append("the complaints desk is closed to everyone else")
    if not all(0 < v <= 10000 for v in q["goals_bp"].values()) or not whole(q["grace_minutes"]):
        out.append("goals are shares of ten thousand and the grace is whole minutes")
    if not set(r["fast_topics"]) | {"privacy", "account"} <= set(q["with_you"]["never"]) <= set(r["topics"]) or not whole(q["with_you"]["max"]):
        out.append("nobody is added to a personal, safety or security ticket")
    if not set(q["procedures"]) <= set(ids) or any(not any(s["yes"] for s in v) or len({s["id"] for s in v}) != len(v) for v in q["procedures"].values()):
        out.append("a procedure belongs to a known issue and asks before it changes something")
    if q["needs"]["slower"] < 2 or not all(whole(q["rest"][k]) for k in ("minutes", "within", "a_day")) or q["practice"]["good"] < 3:
        out.append("more time is at least twice as long, a rest ends and a skill needs three good answers")
    from core import regions, support_route
    if set(q["regions"]["zones"]) - set(q["regions"]["ids"]) or any(not support_route.region(c) for c in regions.COUNTRIES):
        out.append("every country has a region")
    return out


def region_lists():
    from core import regions, support_route
    out = {}
    for c in sorted(regions.COUNTRIES):
        out.setdefault(support_route.region(c), []).append(c)
    return {k: " ".join(v) for k, v in sorted(out.items())}


def text(r):
    return ("// GENERATED by tools/support_register.py from catalog/support.v1.json. Do not edit by hand.\n"
            "export const SUPPORT_RULES = " + json.dumps(r, ensure_ascii=False, separators=(",", ":")) + " as const;\n"
            "export const SUPPORT_REGIONS = " + json.dumps(region_lists(), separators=(",", ":")) + " as const;\n")


PLANS = os.path.join(ROOT, "catalog", "support-plans.v1.json")
PLANS_TS = os.path.join(ROOT, "ts", "src", "supportplans.generated.ts")
TIERS = ("free", "plus", "pro", "max")


def plan_problems(p):
    """A higher plan never gives less, every feature starts at a plan, and nothing that is on every plan is ever sold as one."""
    out = []
    for k, v in p["limits"].items():
        n = [float("inf") if v.get(t) is None else v[t] for t in TIERS]
        if set(v) != set(TIERS) or n != sorted(n) or any(x is not None and not (isinstance(x, int) and x >= 0) for x in v.values()):
            out.append(f"plan limit {k} never goes down with a higher plan and is a whole number")
    out += [f"plan feature {k} starts at a plan" for k, v in p["features"].items() if v not in TIERS]
    out += [f"{k} is on every plan and never sold as an extra" for k in p["every_plan"] if k in p["features"]]
    return out


def plans_text(p):
    return ("// GENERATED by tools/support_register.py from catalog/support-plans.v1.json. Do not edit by hand.\n"
            "export const SUPPORT_PLANS = " + json.dumps(p, ensure_ascii=False, separators=(",", ":")) + " as const;\n")


def main(argv):
    with open(SRC, encoding="utf-8") as f:
        r = json.load(f)
    with open(PLANS, encoding="utf-8") as f:
        plans = json.load(f)
    bad = problems(r) + plan_problems(plans)
    if bad:
        print("\n".join(bad))
        return 1
    t = text(r)
    if "--check" in argv:
        with open(PLANS_TS, encoding="utf-8") as f:
            if f.read() != plans_text(plans):
                print("ts/src/supportplans.generated.ts is stale: run python3 tools/support_register.py")
                return 1
        with open(TS, encoding="utf-8") as f:
            return 0 if f.read() == t else (print("ts/src/support.generated.ts is stale: run python3 tools/support_register.py") or 1)
    with open(TS, "w", encoding="utf-8") as f:
        f.write(t)
    with open(PLANS_TS, "w", encoding="utf-8") as f:
        f.write(plans_text(plans))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
