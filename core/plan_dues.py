"""A LynkOmni plan whose payment failed (catalog/plan-dues.v1.json; automation dunning, build section 12): when it is asked for again and
when the plans become Free. Pure rules on whole seconds and whole minor units; services/plan_dues.py keeps the record."""
import json, os

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "plan-dues.v1.json"), encoding="utf-8") as _f:
    R = json.load(_f)
DAY = 86400


def whole(n):
    if isinstance(n, bool) or not isinstance(n, int) or n <= 0: raise ValueError("a whole amount in minor units")
    return n


def reason(code):
    """The provider's own code is never kept or shown: one of LynkOmni's plain reasons, else other."""
    return code if code in R["account_only"] else "other"


def try_at(failed_at, n):
    """The moment of try n (1, 2, 3): so many days after the first failure, in the morning, never earlier than the full days."""
    day = int(failed_at) // DAY + R["tries_after_days"][n - 1]
    at = day * DAY + R["hour_utc"] * 3600
    return at if at >= int(failed_at) + (R["tries_after_days"][n - 1] - 1) * DAY else at + DAY


def step(due, now):
    """What to do for one open bill now: "wait" (nothing yet, or the provider has not answered), "ask" (the next try) or "free"."""
    if due["asking"]: return "wait"
    if due["tries"] >= len(R["tries_after_days"]): return "free"
    return "ask" if now >= try_at(due["failed_at"], due["tries"] + 1) else "wait"
