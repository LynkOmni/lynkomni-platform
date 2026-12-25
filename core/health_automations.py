"""When the health service acts by itself (MED, blueprint section 121; section 9C): pure rules read from
catalog/health-automations.v1.json. services/health_automations.py runs them on LynkFlow. Whole numbers only."""
import json
import os

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "health-automations.v1.json"), encoding="utf-8") as _f:
    RULES = json.load(_f)
T, DAY = RULES["times"], 86400


def step_due(at, now, steps, told):
    """The reminder to send now, in the units of `steps` before `at`, or None: the smallest one reached, once, and never after `at`."""
    if now >= at:
        return None
    reached = [x for x in steps if at - now <= x]
    return min(reached) if reached and min(reached) not in told else None


def runs_out(given_at, days, now):
    """A medicine taken every day ends `days` after it was handed over; True inside the last days before that, and after it."""
    return days is not None and days > 0 and now >= given_at + (days - T["refill_before_days"]) * DAY


def rise(by_day, today):
    """`by_day` holds {day: number}. The last seven days against the middle of the four weeks before; None when there is nothing to ask."""
    r = RULES["rise"]
    week = lambda k: sum(by_day.get(today - k * r["days"] - i, 0) for i in range(r["days"]))
    now, before = week(0), sorted(week(k) for k in range(1, r["weeks_before"] + 1))
    n = len(before)
    usual = before[n // 2] if n % 2 else (before[n // 2 - 1] + before[n // 2]) // 2
    return {"now": now, "usual": usual} if now >= r["at_least"] and now > r["times"] * usual else None


def cover_state(due_day, grace_days, today):
    """How a contribution stands, by the insurer's own dates: a reminder, late inside the grace period, or ended."""
    if today <= due_day:
        left = due_day - today
        return ("due", left) if left in T["contribution_before_days"] else None
    late = today - due_day
    return ("late", grace_days - late) if late <= grace_days else ("ended", 0)


def share(n):
    """A count that may leave the place: small groups are hidden."""
    return n if n >= RULES["limits"]["smallest_group"] else None


def same_treatment(claims):
    """Claims of one member for one care code on one day, sent twice under different numbers. A question for a person, never fraud."""
    seen = {}
    for c in claims:
        seen.setdefault((c["member"], c["code"], c["day"]), set()).add(c["ref"])
    return sorted(tuple(sorted(v)) for v in seen.values() if len(v) > 1)
