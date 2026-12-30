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
        if not whole(pt.get("every")) or not pt["every"] or not whole(pt.get("give")) or not (0 if p.get("visit") or p.get("own") else 1) <= pt["give"] <= R["points"]["most_per_step"]: return "points"
        if pt.get("months") is not None and pt["months"] not in R["points"]["expire_months"]: return "expire"
        if pt.get("stay") and pt.get("months") is None: return "expire"
    bad = earn_problem(p)
    if bad: return bad
    pl = p.get("places", [])
    if len(pl) > R["run"]["places_most"] or len(set(pl)) != len(pl) or not all(isinstance(q, str) and q for q in pl): return "places"
    lv = p.get("levels", [])
    if len(lv) > R["levels"]["most"] or any(not whole(x.get("from")) or not x["from"] or not x.get("name") or not whole(x.get("bonus_bp")) or x["bonus_bp"] > R["levels"]["most_bonus_bp"] for x in lv): return "levels"
    if any(len(x.get("perk") or "") > R["levels"]["perk_most"] for x in lv): return "text"
    if any(b["from"] <= a["from"] or b["bonus_bp"] < a["bonus_bp"] for a, b in zip(lv, lv[1:])): return "levels"
    st = p.get("stamps", []); lo, hi = R["stamps"]["need"]
    if len(st) > R["stamps"]["most_cards"] or len({x.get("id") for x in st}) != len(st) or any(not whole(x.get("need")) or not lo <= x["need"] <= hi or not whole(x.get("least")) or not x.get("reward") for x in st): return "stamps"
    rw = p.get("rewards", [])
    if len(rw) > R["rewards"]["most"] or len({x.get("id") for x in rw}) != len(rw) or any(not whole(x.get("cost")) or not x["cost"] or not x.get("name") for x in rw): return "rewards"
    for x in rw:
        bad = reward_problem(x)
        if bad: return bad
    if not whole(p.get("cashback_bp", 0)) or p.get("cashback_bp", 0) > R["cashback"]["most_bp"]: return "cashback"
    return None


def earn_problem(p):
    """What is wrong with what earns points beside the amount, the present for joining, the first day and the shop's own words."""
    e, pt = R["earn"], p.get("points")
    if any(k in p for k in ("visit", "own", "none", "least", "hello")) and pt is None: return "points_first"
    if not whole(p.get("visit", 0)) or p.get("visit", 0) > e["visit_most"] or not whole(p.get("least", 0)): return "number"
    own, none = p.get("own", {}), p.get("none", [])
    if len(own) > e["goods_most"] or len(none) > e["goods_most"] or any(not k or not whole(n) or not 0 < n <= e["piece_most"] for k, n in own.items()) or any(not k for k in none) or len(set(none)) != len(none) or set(own) & set(none): return "goods"
    h = p.get("hello")
    if h is not None and (bool(h.get("points")) == bool(h.get("reward")) or not whole(h.get("points", 0)) or h.get("points", 0) > R["hello"]["most_points"]): return "hello"
    if len(p.get("word") or "") > e["word_most"] or len(p.get("terms") or "") > e["terms_most"]: return "text"
    return None if p.get("start") is None or day_ok(p["start"]) else "days"


def day_ok(x):
    try: return date.fromisoformat(x).isoformat() == x
    except (ValueError, TypeError): return False


def reward_problem(x):
    """What is wrong with one reward's own terms: what it takes off, its days and its words."""
    q, k = R["rewards"], x.get("kind", "thing")
    if k not in q["kinds"] or (k == "amount" and (not whole(x.get("off")) or not x["off"])) or (k == "percent" and (not whole(x.get("bp")) or not 0 < x["bp"] <= FULL or not whole(x.get("most")) or not x["most"])): return "off"
    if not whole(x.get("basket", 0)): return "amount"
    if not whole(x.get("days", q["voucher_days"])) or not q["days"][0] <= x.get("days", q["voucher_days"]) <= q["days"][1]: return "voucher_days"
    if any(x.get(d) is not None and not day_ok(x[d]) for d in ("from", "to")) or (x.get("from") and x.get("to") and x["to"] < x["from"]): return "days"
    return "text" if any(len(x.get(w) or "") > q["text_most"] for w in ("about", "how")) else None


def terms_of(x): return {k: x[k] for k in ("kind", "off", "bp", "most", "basket", "how") if x.get(k)}


def off_bill(v, total):
    """What a voucher takes off this bill: {"off": n}, or {"why": "basket"} when the bill is too small for it. A thing takes nothing off."""
    if total < v.get("basket", 0): return {"why": "basket"}
    k = v.get("kind", "thing"); n = v["off"] if k == "amount" else min(total * v["bp"] // FULL, v["most"]) if k == "percent" else 0
    return {"off": min(n, total)}


def base_points(p, total, items=None, parts=None, first_today=False):
    """Points of one sale before a level's extra: the amount without the goods that give none, some goods by the piece, and the visit once a day."""
    pt = p.get("points")
    if not pt or total <= 0 or total < p.get("least", 0): return 0
    count = max(0, total - sum((parts or {}).get(k, 0) for k in p.get("none", [])))
    return count // pt["every"] * pt["give"] + sum(n * (items or {}).get(k, 0) for k, n in p.get("own", {}).items()) + (p.get("visit", 0) if first_today else 0)
def bonus(points, bp): return points * bp // FULL


def level_of(levels, earned):
    """The highest level the points earned in the window reach, as its place in the list, or -1."""
    return max((i for i, x in enumerate(levels) if earned >= x["from"]), default=-1)


def earned_in(lots, day):
    """Points earned by buying in the window that ends today, bonus and gifts left out."""
    since = (date.fromisoformat(day) - timedelta(days=R["levels"]["window_days"])).isoformat()
    return sum(x["base"] for x in lots if since < x["day"] <= day)


def usable(lots, day): return [x for x in sorted(lots, key=lambda x: (x["until"] or "9999", x["day"])) if x["left"] and (x["until"] is None or day <= x["until"])]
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


def days_between(a, b): return (date.fromisoformat(b) - date.fromisoformat(a)).days


def birthday_ok(md):
    try: date.fromisoformat(f"2024-{md}"); return len(md) == 5        # 2024 is a leap year: 29 February is a birthday
    except (ValueError, TypeError): return False


def is_birthday(md, day):
    """29 February is kept on 28 February in a year without it."""
    d = date.fromisoformat(day)
    if md == "02-29" and not (d.year % 4 == 0 and (d.year % 100 or d.year % 400 == 0)): return day[5:] == "02-28"
    return day[5:] == md


def until(day, months): return None if months is None else add_months(day, months)


def level_now(x, lv, day):
    """The level that counts today: the one earned, or a higher one given by hand until its end."""
    h = x.get("hand"); return min(max(x["level"], h["level"]), len(lv) - 1) if h and day <= h["until"] else x["level"]
def takes_part(p, place): return not p.get("places") or place is None or place in p["places"]
