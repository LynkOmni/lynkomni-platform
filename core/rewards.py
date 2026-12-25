"""LynkRewards for its members (catalog/rewards.v1.json; SERVICES UPDATE 67.4): points kept in lots with the day they run out,
levels, stamp cards, rewards, birthdays and what the owner should look at. Whole numbers only; days are ISO dates."""
import json, os
from datetime import date, timedelta

from core.person_side import add_days, add_months, whole

R = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "rewards.v1.json"), encoding="utf-8"))
FULL = 10000


def programme_problem(p):
    """What is wrong with a shop's own programme, or None."""
    pt = p.get("points")
    if pt is not None:
        if not whole(pt.get("every")) or not pt["every"] or not whole(pt.get("give")) or not 1 <= pt["give"] <= R["points"]["most_per_step"]: return "points"
        if pt.get("months") is not None and pt["months"] not in R["points"]["expire_months"]: return "expire"
    lv = p.get("levels", [])
    if len(lv) > R["levels"]["most"] or any(not whole(x.get("from")) or not x["from"] or not x.get("name") or not whole(x.get("bonus_bp")) or x["bonus_bp"] > R["levels"]["most_bonus_bp"] for x in lv): return "levels"
    if any(b["from"] <= a["from"] or b["bonus_bp"] < a["bonus_bp"] for a, b in zip(lv, lv[1:])): return "levels"
    st = p.get("stamps", []); lo, hi = R["stamps"]["need"]
    if len(st) > R["stamps"]["most_cards"] or len({x.get("id") for x in st}) != len(st) or any(not whole(x.get("need")) or not lo <= x["need"] <= hi or not whole(x.get("least")) or not x.get("reward") for x in st): return "stamps"
    rw = p.get("rewards", [])
    if len(rw) > R["rewards"]["most"] or len({x.get("id") for x in rw}) != len(rw) or any(not whole(x.get("cost")) or not x["cost"] or not x.get("name") for x in rw): return "rewards"
    if not whole(p.get("cashback_bp", 0)) or p.get("cashback_bp", 0) > R["cashback"]["most_bp"]: return "cashback"
    return None


def base_points(p, total): return total // p["points"]["every"] * p["points"]["give"] if p.get("points") and total > 0 else 0
def bonus(points, bp): return points * bp // FULL


def level_of(levels, earned):
    """The highest level the points earned in the window reach, as its place in the list, or -1."""
    return max((i for i, x in enumerate(levels) if earned >= x["from"]), default=-1)


def earned_in(lots, day):
    """Points earned by buying in the window that ends today, bonus and gifts left out."""
    since = (date.fromisoformat(day) - timedelta(days=R["levels"]["window_days"])).isoformat()
    return sum(x["base"] for x in lots if since < x["day"] <= day)


def usable(lots, day): return [x for x in sorted(lots, key=lambda x: (x["until"] or "9999", x["day"], x["id"])) if x["left"] and (x["until"] is None or day <= x["until"])]
def balance(lots, day): return sum(x["left"] for x in usable(lots, day))


def take(lots, n, day):
    """Take n points, those that run out first going first. Returns what was taken as [(lot id, points)], or None when there are too few."""
    if not whole(n) or not n or balance(lots, day) < n: return None
    out = []
    for x in usable(lots, day):
        k = min(n, x["left"]); x["left"] -= k; n -= k; out.append((x["id"], k))
        if not n: return out


def expiring(lots, day):
    """{day: points} running out within the days a member is told ahead."""
    end, out = add_days(day, R["points"]["tell_days"]), {}
    for x in usable(lots, day):
        if x["until"] is not None and x["until"] <= end: out[x["until"]] = out.get(x["until"], 0) + x["left"]
    return out


def birthday_ok(md):
    try: date.fromisoformat(f"2024-{md}"); return len(md) == 5        # 2024 is a leap year: 29 February is a birthday
    except (ValueError, TypeError): return False


def is_birthday(md, day):
    """29 February is kept on 28 February in a year without it."""
    d = date.fromisoformat(day)
    if md == "02-29" and not (d.year % 4 == 0 and (d.year % 100 or d.year % 400 == 0)): return day[5:] == "02-28"
    return day[5:] == md


def until(day, months): return None if months is None else add_months(day, months)
