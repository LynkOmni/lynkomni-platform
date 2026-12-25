"""A cardholder's own rules (catalog/card-side.v1.json; SERVICES UPDATE 67.11). Whole minor units; days are ISO dates."""
import json, os
from datetime import date

R = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "card-side.v1.json"), encoding="utf-8"))
OPEN = {**{w: True for w in R["ways"]}, "each": None, "month": None}


def rules_ok(r):
    return set(r) == set(OPEN) and all(isinstance(r[w], bool) for w in R["ways"]) and all(r[k] is None or (isinstance(r[k], int) and not isinstance(r[k], bool) and r[k] > 0) for k in ("each", "month"))


def looser(old, new):
    """Whether anything is allowed that was not allowed before."""
    up = lambda a, b: a is not None and (b is None or b > a)
    return any(new[w] and not old[w] for w in R["ways"]) or up(old["each"], new["each"]) or up(old["month"], new["month"])


def refused(rules, amount, spent, how, abroad):
    """Why the person's own rules refuse a payment, or None. Unknown facts are never guessed: only what the issuer said is checked."""
    if how in R["ways"] and not rules[how]: return how
    if abroad and not rules["abroad"]: return "abroad"
    if rules["each"] is not None and amount > rules["each"]: return "each"
    return "month" if rules["month"] is not None and spent + amount > rules["month"] else None


def trip_problem(countries, start, end, today, known):
    T = R["trip"]
    if not countries or len(countries) > T["most_countries"] or len(set(countries)) != len(countries) or any(c not in known for c in countries): return "countries"
    try: a, b, t = (date.fromisoformat(x) for x in (start, end, today))
    except (TypeError, ValueError): return "days"
    return "days" if b < a or b < t or (a - t).days > T["ahead_days"] else "long" if (b - a).days + 1 > T["most_days"] else None


def may_dispute(state, day, today):
    """A payment that went through, within the days the register allows, and not disputed already."""
    return state in ("authorized", "settled") and 0 <= (date.fromisoformat(today) - date.fromisoformat(day)).days <= R["dispute"]["within_days"]


def price_rise(amounts): return len(amounts) > 1 and amounts[-1] > amounts[-2]
