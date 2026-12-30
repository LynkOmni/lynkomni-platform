"""LynkRewards for the shop that wants more from its programme (catalog/rewards.v1.json offers to causes; section 14): bonus offers, challenges
and streaks, referrals, points for other things, what the points outstanding are worth, trying a programme on past sales and a fair comparison.
Whole numbers only; days are ISO dates; a sale here is {id, member, day, hour, total, items, place}."""
import hashlib
from datetime import date, timedelta

from core import rewards as W
from core.person_side import add_days, add_months, whole

R, FULL = W.R, W.FULL
_day = lambda x: isinstance(x, str) and len(x) == 10 and bool(date.fromisoformat(x))


def offer_problem(o):
    q = R["offers"]
    if o.get("kind") not in q["kinds"] or not o.get("id") or not o.get("name"): return "kind"
    if o["kind"] == "times" and not (whole(o.get("value")) and q["times"][0] <= o["value"] <= q["times"][1]): return "value"
    if o["kind"] == "extra" and not (whole(o.get("value")) and 0 < o["value"] <= q["most_extra"]): return "value"
    if o["kind"] == "voucher" and not o.get("reward"): return "value"
    try:
        if not _day(o.get("from")) or not _day(o.get("to")) or o["to"] < o["from"]: return "days"
    except ValueError: return "days"
    if any(not isinstance(x, int) or not 0 <= x <= 6 for x in o.get("weekdays", [])): return "days"
    h = o.get("hours")
    if h and not (0 <= h[0] < h[1] <= 24): return "days"
    if not whole(o.get("least", 0)) or not whole(o.get("pot", 0)) or (o["kind"] != "voucher" and not o.get("pot")): return "pot"
    if not whole(o.get("hold_bp", 0)) or o.get("hold_bp", 0) > q["most_hold_bp"]: return "hold"
    if o.get("each") is not None and (not whole(o["each"]) or not o["each"]): return "each"
    return None


def held_back(offer, member):
    """Whether chance put this member in the group that does not get the offer. The same answer every time, and nothing about the person decides it."""
    return int.from_bytes(hashlib.sha256(f"{offer['id']}|{member}".encode()).digest()[:8], "big") % FULL < offer.get("hold_bp", 0)


def fits(o, sale, level, first=False):
    if not o["from"] <= sale["day"] <= o["to"] or sale["total"] < o.get("least", 0): return False
    if o.get("weekdays") and date.fromisoformat(sale["day"]).weekday() not in o["weekdays"]: return False
    if o.get("hours") and not o["hours"][0] <= sale.get("hour", 0) < o["hours"][1]: return False
    if o.get("items") and not set(o["items"]) & set(sale.get("items", {})): return False
    if o.get("places") and sale.get("place") not in o["places"]: return False
    if o.get("levels") and level not in o["levels"]: return False
    return not o.get("first") or first


def offer_points(o, base): return base * (o["value"] - 1) if o["kind"] == "times" else o["value"] if o["kind"] == "extra" else 0


def best_offer(offers, sale, member, level, base, used, given, first=False):
    """The one offer that gives this member most, or None. `given` is what each pot gave so far, `used` how often this member had each offer."""
    out = []
    for o in offers:
        if o.get("ended") or not fits(o, sale, level, first) or held_back(o, member) or (o.get("each") and used.get(o["id"], 0) >= o["each"]): continue
        n = offer_points(o, base)
        if o["kind"] != "voucher":
            n = min(n, o["pot"] - given.get(o["id"], 0))
            if n <= 0: continue
        elif o.get("pot") and given.get(o["id"], 0) >= o["pot"]: continue
        out.append((n, o["kind"] == "voucher", o["id"], o))
    if not out: return None
    n, _, _, o = max(out, key=lambda x: (x[0], x[1], x[2])); return o, n


def challenge_problem(c):
    q = R["challenges"]
    if c.get("kind") not in q["kinds"] or not c.get("id") or not c.get("name"): return "kind"
    if not whole(c.get("need")) or not c["need"] or (c["kind"] != "spend" and c["need"] > q["most_need"]): return "need"
    try:
        if not _day(c.get("from")) or not _day(c.get("to")) or c["to"] < c["from"]: return "days"
    except ValueError: return "days"
    if bool(c.get("points")) == bool(c.get("reward")) or not whole(c.get("points", 0)): return "prize"
    st = c.get("steps", [])
    if len(st) > q["most_steps"] or any(not whole(x.get("need")) or not x["need"] or bool(x.get("points")) == bool(x.get("reward")) or not whole(x.get("points", 0)) for x in st) or any(b["need"] <= a["need"] for a, b in zip(st, [*st[1:], c])): return "steps"
    if c.get("monthly") and c["kind"] == "weeks": return "steps"
    if c["kind"] == "weeks" and (date.fromisoformat(c["to"]) - date.fromisoformat(c["from"])).days < c["need"] * 7 - 1: return "days"
    return None


def week_of(day): d = date.fromisoformat(day); return (d - timedelta(days=d.weekday())).isoformat()


def steps_of(c):
    """Every step of a challenge with its need and prize; the last one is the goal."""
    return [*c.get("steps", []), {k: c.get(k) for k in ("need", "points", "reward")}]
def window(c, day):
    """The days that count for a challenge on this day: all of its days, or those of the month for a monthly one."""
    if not c.get("monthly"): return c["from"], c["to"]
    first = day[:8] + "01"; return max(c["from"], first), min(c["to"], add_days(add_months(first, 1), -1))
def step_key(c, i, day):
    """What a won step is kept under: the goal by the challenge's own id, a step on the way by its number, a monthly one with its month."""
    return c["id"] + (f"#{i}" if i < len(c.get("steps", [])) else "") + (f"@{day[:7]}" if c.get("monthly") else "")


def progress(c, sales, today):
    """How far a member is, from their own sales inside the challenge's days. A streak is the weeks in a row that end now (or last week)."""
    first, last = window(c, today); mine = [s for s in sales if first <= s["day"] <= min(last, today) and s["total"] >= c.get("least", 0)]
    if c["kind"] == "sales": return len(mine)
    if c["kind"] == "spend": return sum(s["total"] for s in mine)
    if c["kind"] == "items": return sum(n for s in mine for k, n in s.get("items", {}).items() if not c.get("items") or k in c["items"])
    if c["kind"] == "places": return len({s.get("place") for s in mine if s.get("place")})
    weeks, w, n = {week_of(s["day"]) for s in mine}, week_of(today), 0
    if w not in weeks: w = add_days(w, -7)
    while w in weeks: n += 1; w = add_days(w, -7)
    return n


def worth(points, per_100): return points * per_100 // 100


def liability(left, used, gone, per_100):
    """What the outstanding points are worth. History leaves a share off only once enough points were used or ran out."""
    seen = used + gone; share = used * FULL // seen if seen >= R["liability"]["min_history"] else FULL
    return {"points": left, "worth": worth(left, per_100), "used_share_bp": share, "expected": worth(left, per_100) * share // FULL, "too_little_history": seen < R["liability"]["min_history"]}


def trial(now, new, sales, per_100):
    """Both programmes on the same past sales: points and what they cost. Levels follow the points of the last year in each programme."""
    def run(p):
        lots, pts, credit, got, came = {}, 0, 0, set(), set()
        for s in sorted(sales, key=lambda s: (s["day"], s["id"])):
            base = W.base_points(p, s["total"], s.get("items"), s.get("parts"), (s["member"], s["day"]) not in came); came.add((s["member"], s["day"])); mine = lots.setdefault(s["member"], []); lv = p.get("levels", []); at = W.level_of(lv, W.earned_in(mine, s["day"]))
            n = base + (W.bonus(base, lv[at]["bonus_bp"]) if at >= 0 else 0); mine.append({"day": s["day"], "base": base}); pts += n; credit += s["total"] * p.get("cashback_bp", 0) // FULL
            if n: got.add(s["member"])
        return {"points": pts, "worth": worth(pts, per_100), "store_credit": credit, "members": len(got)}
    a, b, took = run(now), run(new), sum(s["total"] for s in sales)
    return {"now": a, "new": b, "sales": took, "cost_now_bp": (a["worth"] + a["store_credit"]) * FULL // took if took else 0, "cost_new_bp": (b["worth"] + b["store_credit"]) * FULL // took if took else 0}


def proof(offer, spent):
    """Average spending of members who could get the offer beside those chance left out: {member: total}. None for a group below five."""
    least = R["proof"]["smallest_group"]; out = [v for k, v in spent.items() if held_back(offer, k)]; got = [v for k, v in spent.items() if not held_back(offer, k)]
    if len(out) < least or len(got) < least: return None
    a, b = sum(got) // len(got), sum(out) // len(out); return {"with": a, "without": b, "with_n": len(got), "without_n": len(out), "difference": a - b}
