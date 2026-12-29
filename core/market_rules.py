"""LynkMarket's categories with their own rules (MARKETPLACE UPDATE, blueprint 104.6 section 9; catalog/market.v1.json rules): alcohol, pharmacy
items, food with allergens, hot food and things sold by weight. The TypeScript port is ts/src/marketrules.ts; contract/vectors/market.v1.json
proves both agree. A country's age, hours and what it allows come only from its lawyer's answer, never from here."""
from core import market as M

R = M.MARKET["rules"]
DAY = 86400


def kind_of(category):
    """age_checked, pharmacy or None."""
    return (M.MARKET["categories"].get(category) or {}).get("rules")


def law_problem(x):
    """What is wrong with a country's written law, or None. {allowed, age, delivery, hours: [from, to] or None, source, lawyer}"""
    if any(not str(x.get(k) or "").strip() for k in R["law"]["needs"]): return "source"
    if not isinstance(x.get("allowed"), bool) or not isinstance(x.get("delivery"), bool): return "allowed"
    if x.get("age") is not None and not (M.whole(x["age"]) and 1 <= x["age"] <= 99): return "age"
    h = x.get("hours")
    if h is not None and not (len(h) == 2 and all(M.whole(n) and n <= 1440 for n in h) and h[0] != h[1]): return "hours"
    return None


def in_hours(hours, minute):
    """Whether it may be sold at this minute of the day; hours may pass midnight. None: at any time."""
    if hours is None: return True
    a, b = hours; return a <= minute < b if a < b else minute >= a or minute < b


def may_sell(category, law, day, minute, licence_until, way):
    """None when this shop may sell this now, otherwise: coming_soon, no_licence, not_now or pickup_only."""
    k = kind_of(category)
    if not k: return None
    if not law or not law["allowed"] or day >= law["day"] + R["law"]["good_days"] or (k == "age_checked" and law.get("age") is None): return "coming_soon"
    if licence_until is None or day > licence_until: return "no_licence"
    if way == "delivery" and not law["delivery"]: return "pickup_only"
    return None if in_hours(law.get("hours"), minute) else "not_now"


def food_problem(category, facts):
    """What a dish still has to say before it is offered, or None. facts: {allergens: [..] | "ask", hot_minutes}"""
    if (M.MARKET["categories"].get(category) or {}).get("kind") != "food" or kind_of(category): return None
    a = facts.get("allergens")
    if a != "ask" and not (isinstance(a, list) and set(a) <= set(R["food"]["allergens"]) and len(set(a)) == len(a)): return "allergens"
    n = facts.get("hot_minutes")
    return None if n is None or (M.whole(n) and R["hot"]["least"] <= n <= R["hot"]["most"]) else "hot_minutes"


def hot_state(ready_at, minutes, now):
    """fine, hurry or make_again."""
    left = ready_at + minutes * 60 - now
    return "make_again" if left <= 0 else "hurry" if left <= R["hot"]["hurry_minutes"] * 60 else "fine"


def weighed(line, real_milli):
    """What the scale changes: {pay, back} in whole minor units, or {why: too_light}. The buyer never pays more than for the weight asked."""
    if not M.whole(real_milli) or real_milli * 10_000 < line["qty_milli"] * R["weighed"]["least_part_bps"]: return {"why": "too_light"}
    q = min(real_milli, line["qty_milli"]); asked, pay = M.line_value(line), M.line_value({**line, "qty_milli": q, "off": M.half_up(line.get("off", 0) * q, line["qty_milli"])})
    return {"pay": pay, "back": asked - pay}


def most_each(facts):
    """The most of one pharmacy item in one order; a shop may only ask for less than the usual most, a pharmacist for more up to the top."""
    n = facts.get("most_each_milli"); return R["pharmacy"]["most_each_milli"] if n is None else min(n, R["pharmacy"]["most_each_top_milli"])
