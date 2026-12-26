"""The plans of LynkSupport as a business's own help desk (SUPPORT, owner locked 2026-12-25): what each plan holds. The limits and features
live only in catalog/support-plans.v1.json; ts/src/supportplan.ts gives the same answers."""
import json
import os

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "support-plans.v1.json"), encoding="utf-8") as _f:
    PLANS = json.load(_f)
TIERS = ("free", "plus", "pro", "max")


def limit(tier, what):
    """A limit of this plan; None: no limit."""
    return PLANS["limits"][what][tier]


def at_least(tier, first):
    return TIERS.index(tier) >= TIERS.index(first)


def has(tier, feature):
    first = PLANS["features"].get(feature)
    return first is not None and at_least(tier, first)


def month(tier, used):
    """Where the month stands. A customer can always write and is always answered: a limit only tells the owner."""
    n = limit(tier, "tickets_a_month")
    state = "ok" if n is None or used * 100 < n * PLANS["tell_owner_pct"] else "soon" if used <= n else "over"
    return {"state": state, "limit": n, "answered": True}
